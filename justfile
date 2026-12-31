# Pantheon. An app's own recipes: `cd apps/podium && just`.

# Show available recipes.
default:
    @just --list

# Everything CI checks for one app: `just ci podium`.
ci app:
    cd apps/{{ app }} && just ci

# Everything CI checks for all apps.
ci-all: test-ci
    #!/usr/bin/env bash
    set -euo pipefail
    for app in $(jq -r 'keys_unsorted[]' ci/apps.json); do just ci "$app"; done

# Run an app with hot reload: `just dev podium`.
dev app:
    cd apps/{{ app }} && just dev

# Test the CI scripts and check the workflows' and recipes' format.
test-ci:
    python3 -m unittest discover -s ci/scripts -p '*_test.py'
    for t in ci/scripts/*.test.sh; do bash "$t"; done
    shellcheck ci/scripts/*.sh
    just --unstable --fmt --check
    just --unstable --fmt --check -f ci/common.just

# Create or update the labels CI uses, for every app in ci/apps.json.
labels:
    #!/usr/bin/env bash
    set -euo pipefail
    label() { gh label create "$1" --color "$2" --description "$3" --force; }
    for app in $(jq -r 'keys_unsorted[]' ci/apps.json); do
        label "app:$app" 1d76db "Changes apps/$app (added automatically)"
        label "$app:patch" c5def5 "Release $app: patch bump"
        label "$app:minor" 0e8a16 "Release $app: minor bump"
        label "$app:major" d93f0b "Release $app: major bump"
    done
    label no-release ededed "Merge without a release (CI, config, docs, dependencies)"
    label windows 0078D6 "Run the Windows checks on this PR"
    label dependencies 0366d6 "Dependency updates"
