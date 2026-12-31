# Argus

A desktop review cockpit for GitLab merge requests and GitHub pull requests.
Rust + Tauri 2 + React + TypeScript + Vite.

## Install (macOS)

The app is not notarized: on first launch, allow it once via System Settings →
Privacy & Security → Open Anyway. A downloaded copy of an older release that
macOS calls "damaged" needs `xattr -cr /Applications/Argus.app`.

## Prerequisites

- Rust stable (`rust-toolchain.toml` pins `rustfmt` + `clippy`)
- Node 22 + `pnpm` 10
- Tauri 2 system prerequisites: <https://tauri.app/start/prerequisites/>
- `just` (`brew install just`)

## Get started

In `apps/argus`:

```
pnpm install
just dev    # run the app (hot reload)
just ci     # fmt, clippy, tests, eslint, vitest, build (shared common.just)
just build  # .app + .dmg
```

`just test-integration` runs the opt-in tests against the real GitHub API (needs `gh` and `INTEGRATION_TOKEN`).

See `CLAUDE.md` for the layout and conventions, `CHANGELOG.md` for releases.
