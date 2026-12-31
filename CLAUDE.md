# CLAUDE.md — Pantheon

Four Tauri apps in one repo. Each app has its own rules in `apps/<app>/CLAUDE.md`: read that file before
you change the app. This file holds what they share; the [README](README.md) explains the layout, labels
and releases.

## Working here

- Run recipes in the app's folder (`cd apps/podium && just ci`). `pnpm install` runs in the root.
- An app never imports from another app. Shared frontend settings go in `packages/config`.
- Change a shared recipe in `ci/common.just`, not in an app's justfile. A change there, in
  `packages/config` or in the workflows affects every app: run `just ci-all`.
- Changed a CI script or workflow? Run `just test-ci` and `actionlint`.
- A new app needs an entry in `ci/apps.json`, its name in `build.yml`, and `just labels`.
- Don't add `packageManager` to a `package.json`: CI sets pnpm 10, and a second version fails its setup.

## Pull requests and releases

- Every code change goes through a branch and a PR, never straight to `main`. No GitHub issue needed: the
  PR explains what and why.
- Never add a `Co-Authored-By` trailer.
- **Merging is releasing.** Get explicit confirmation from the user before you merge
  (`gh pr merge N --squash`).
- Give a PR one release label for each app it releases (`podium:patch`, `podium:minor`, `podium:major`),
  and add an entry under `## [Unreleased]` in that app's `CHANGELOG.md`, user-facing changes only. Use
  `no-release` for CI, config, docs and dependencies. The heading must stay exactly `## [Unreleased]`.
- After merging `main` into a branch, check that your changelog entries are still under
  `## [Unreleased]`: Git can move them under a version that is already released.
- Never bump a version or create a tag by hand; `just version` is for emergencies only.
- `build.yml` must keep its name: the release starts it.

## The `windows` label

`main` always runs the Windows checks, and a failure there blocks the release. Add `windows` to a PR to
run them before the merge, and wait for them, when it:

- touches `cfg(windows)`, `cfg(unix)` or `target_os` code, or platform-specific modules
- changes file paths, drive letters or case sensitivity; process spawning, PTY or shell quoting;
  environment variables; WSL
- changes the Windows settings in `tauri.conf.json` or installer scripts
- adds or upgrades a dependency with platform-specific code, or bumps the Rust toolchain
- fixes a Windows bug

Each app's CLAUDE.md lists its Windows-sensitive files. If unsure, add the label.
