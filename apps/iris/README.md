# Iris

A cross-platform desktop **remote file manager over SSH** (in the spirit of
Forklift), built in **Rust + Tauri 2 + React + TypeScript + Vite**.
**v0.1 — in progress** (Phases 0–2: the island shell, connecting and
browsing over SFTP, and password / key / ssh-agent / `~/.ssh/config` logins
with jump hosts and keychain-remembered secrets; transfers not yet).

See `CLAUDE.md` for the conventions.

## Install (macOS)

The app is not notarized: on first launch, allow it once via System Settings →
Privacy & Security → Open Anyway. If an already-downloaded older release is
reported as "damaged", run `xattr -cr /Applications/Iris.app`.

## Layout

```
Cargo.toml                 # [workspace]; [workspace.package] version is the source of truth
justfile                   # icons + test-integration; imports the shared recipes from ci/common.just
CHANGELOG.md               # Keep a Changelog; PRs add entries under [Unreleased]
crates/iris-core/          # the domain: single entry point (Core), zero Tauri dependency
src-tauri/                 # thin Tauri IPC adapter over iris-core
src/                       # React frontend (presentation only)
```

## Prerequisites

- Rust (stable; `rust-toolchain.toml` pins `rustfmt` + `clippy`)
- Node 22 + `pnpm` 10
- The Tauri 2 system prerequisites for your OS — see
  <https://tauri.app/start/prerequisites/>
- `just` (optional but recommended: `brew install just`)

## Get started

In `apps/iris`:

```
pnpm install
just dev            # run the app (Vite + Tauri, hot reload)
just ci             # fmt, clippy, tests, eslint, vitest, build (from the shared common.just)
just build          # production desktop bundle
```

## Releases

See the [root README](../../README.md#releases).

## License

No license file is included — add one before publishing.
