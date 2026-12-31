#!/usr/bin/env bash
# Release every app with entries under `## [Unreleased]`: one commit on main, one
# tag (`podium-v1.2.3`) and one GitHub Release per app, then build its installers.
#
# The version in an app's Cargo.toml is its last release. The bump is the highest
# `<app>:patch|minor|major` label over the PRs merged since the commit that set it.
# Run from the repo root on an up-to-date main, with GH_TOKEN, GITHUB_REPOSITORY and
# GITHUB_SHA (the tested commit).
set -euo pipefail

root=$PWD
scripts=$root/ci/scripts
notes=$(mktemp -d)
trap 'rm -rf "$notes"' EXIT

# Release only what this run tested. Release commits add nothing to test.
newer=$(git log --first-parent --format=%s "$GITHUB_SHA..HEAD")
if grep -qvE '^(Release .* \[skip ci\])?$' <<< "$newer"; then
  echo "::notice::main moved; the newer run will release"
  exit 0
fi

failed=0
# GitHub Release and installers of a tag. A failure doesn't stop the other apps.
publish() {
  local app=${1%-v*} title
  title="$(python3 ci/scripts/monorepo.py title "$app") v${1##*-v}"
  if ! gh release create "$1" --title "$title" --notes-file "$2" --verify-tag; then
    echo "::error::$1 has no GitHub Release. Rerun this job."
    failed=1
  elif ! gh workflow run build.yml --ref "$1" -f "app=$app"; then
    echo "::error::$1 has no installers. Run: gh workflow run build.yml --ref $1 -f app=$app"
    failed=1
  fi
}

# Tags an earlier run pushed without getting to their GitHub Release.
released=$(gh release list --limit 1000 --json tagName --jq '.[].tagName')
for tag in $(git tag --list '*-v*'); do
  grep -qxF "$tag" <<< "$released" && continue
  (cd "apps/${tag%-v*}" && bash "$scripts/changelog.sh" notes "${tag##*-v}") > "$notes/$tag"
  publish "$tag" "$notes/$tag"
done

apps=$(python3 ci/scripts/monorepo.py pending)
if [ -z "$apps" ]; then
  echo "::notice::No app has entries under ## [Unreleased]; nothing to release."
  exit "$failed"
fi

tags=()
summary=""
for app in $apps; do
  cd "$root/apps/$app"
  bash "$scripts/changelog.sh" unreleased > "$notes/$app"
  current=$(grep -m1 '^version' Cargo.toml | sed -E 's/.*"([^"]+)".*/\1/')
  since=$(git log --first-parent -1 --format=%H -G'^version = ' -- Cargo.toml)
  labels=""
  for sha in $(git rev-list --first-parent "$since..HEAD"); do
    labels+=$(gh api "repos/$GITHUB_REPOSITORY/commits/$sha/pulls" --jq '.[0].labels[]?.name')$'\n'
  done
  cd "$root"
  version=$(python3 ci/scripts/monorepo.py next "$app" "$current" "$labels")
  echo "$app: $current → $version"
  cd "$root/apps/$app"
  bash "$scripts/changelog.sh" release "$version" "$(date -u +%F)"
  bash "$scripts/sync-version.sh" --set "$version"
  cargo update --workspace
  bash "$scripts/sync-version.sh" --check
  cd "$root"
  tags+=("$app-v$version")
  summary+="${summary:+, }$(python3 ci/scripts/monorepo.py title "$app") v$version"
done

git commit -qam "Release $summary [skip ci]"
for tag in "${tags[@]}"; do git tag -a "$tag" -m "$tag"; done

status=0
out=$(git push --atomic origin HEAD:main "${tags[@]}" 2>&1) || status=$?
printf '%s\n' "$out"
if [ "$status" -ne 0 ]; then
  if grep -qE '\[rejected\] +HEAD -> main \((non-fast-forward|fetch first)\)' <<< "$out"; then
    echo "::notice::main moved; the newer run will release"
    exit 0
  fi
  exit "$status"
fi

for tag in "${tags[@]}"; do
  publish "$tag" "$notes/${tag%-v*}"
done
exit "$failed"
