# CLAUDE.md — Podium

Podium is a desktop cockpit for AI coding agents, in Rust + Tauri with a React
frontend. It runs a project's dev servers, terminals and agents, each in its own
PTY, and has a built-in MCP server that lets agents inspect and start those
processes. macOS and Windows are released. The code and `docs/architecture/` are
the source of truth; this file holds the rules.

<!-- rust-base:start -->
<!-- Synced from rust-base. Do not edit this block here; change it in rust-base. -->
## Shared CI and recipes (rust-base)

CI, release and installer builds come from
<https://github.com/Myrras/rust-base>. `.github/workflows/` holds thin
callers (`ci.yml`, `ci-windows.yml`, `pr-checks.yml`, `build.yml`,
`integration.yml`) of its
reusable workflows, pinned `@v2`. The callers and the shared config files
(`.gitattributes`, `.editorconfig`, `rust-toolchain.toml`, `.prettierrc.json`,
`.prettierignore`, `eslint.config.js`, `tsconfig*.json`,
`.github/dependabot.yml`) are synced from rust-base: **change them there**,
not here. Behaviour is documented in the rust-base README.

App-specific CI settings (runner, Windows test scope, extra recipe, release
title prefix, integration packages and env) live in `.github/rust-base.json`.
That file is owned by this repo.

Dependabot runs monthly with minor/patch grouped (Cargo and npm); PRs carry
`release:patch`. Majors of app-specific dependencies come as separate PRs. Shared-stack majors
(React, Tauri, Vite, ESLint, ...) are ignored here: rust-base decides them.

- **Required checks on `main`:** `ci / ci-ok`, `pr-checks / Changelog entry`,
  `pr-checks / Release label`. Don't require `ci / frontend`, `ci / rust`,
  `ci / windows` or any `ci-windows` check. The labels `release:patch`, `release:minor`, `release:major`,
  `no-release` and `windows` must exist.
- **Release labels:** every PR carries exactly one of `release:patch`,
  `release:minor` or `release:major`, enforced by `pr-checks.yml`. Use
  `no-release` for CI, config or docs-only PRs. Merging to `main` releases:
  the version is the latest `v*` tag bumped by the highest label across the PRs
  merged since. Never bump the version or create a tag by hand; `just version`
  is for emergencies only.
- **Changelog gate:** every PR adds an entry under `## [Unreleased]` in
  `CHANGELOG.md` (user-facing changes only, _Keep a Changelog_). `pr-checks.yml`
  fails unless the PR touches `CHANGELOG.md` and that section holds at least one
  `- ` entry. The heading must stay exactly `## [Unreleased]`. `no-release` PRs
  need no entry.
- **`packageManager`:** don't add one to `package.json`. The shared workflows
  set pnpm 10; a second version fails setup.
- **Shared recipes** (`dev`, `dev-signed`, `build`, `build-signed`,
  `install-signed`, `check`, `test-core`, `format`, `version`, `version-check`,
  `rust`, `frontend`, `ci`, `sweep`) come from `ci/common.just` in rust-base.
  The justfile imports it with `import? '~/.rust-base/ci/common.just'`; link
  your clone with `ln -s /path/to/rust-base ~/.rust-base`. Don't redefine those
  names (just rejects duplicates) and never add `set allow-duplicate-recipes`:
  change the shared recipe in rust-base instead. Recipes that CI calls
  (`test-integration`) must not depend on shared recipes: in CI the optional
  import resolves to nothing.

### When to add the `windows` label

Windows CI runs on pushes to `main`, where it gates the release, and on PRs
that carry the `windows` label: `ci-windows.yml` runs it when the label is
added and on every new commit while it is there. On a PR it is not a required
check, so wait for `ci-windows / windows` before merging. Add `windows` to a PR
when it:

- touches `cfg(windows)`, `cfg(unix)` or `target_os` code, or platform-specific modules
- changes file paths, path separators, drive letters or case sensitivity; process spawning, PTY or shell quoting; environment variables; WSL
- changes the Windows settings in `tauri.conf.json` (bundle, NSIS) or installer scripts
- adds or upgrades a dependency with platform-specific code (`tauri`, `windows-rs`, `portable-pty`, …) or bumps the Rust toolchain
- fixes a Windows bug

Skip it for frontend-only, docs-only and purely cross-platform logic changes. If unsure, add it: `main` runs Windows after the merge anyway, and a failure there blocks the release.
<!-- rust-base:end -->

### Windows-sensitive files

For the `windows` label above:

- `crates/podium-core/src/`: `platform.rs`, `platform/wsl_path.rs`, `process/pty.rs`, `backend_settings.rs`, `agent/mod.rs`, `agent/folder_trust.rs`, `mcp/install.rs`, `worktree.rs`, `sweep.rs`
- `src-tauri/`: `src/commands/process.rs`, `src/main.rs`, `tauri.windows.conf.json`, the `bundle` block in `tauri.conf.json`
- tests marked `#[cfg(unix)]` or `#[cfg_attr(windows, ignore = "…")]`

Windows CI tests `-p podium-core` only. The WSL suites run nightly in `integration.yml`, not on PRs.

## Architecture

Notes live in `docs/architecture/`, not here. Read the matching file before changing an area. Changed architecture? Update that file (add one if none fits) and its line below.

- `docs/architecture/overview.md` — crate layout and file tree; read first
- `docs/architecture/core-contract-and-workspace.md` — Orchestrator entry point, sidebar sections, workspace.json
- `docs/architecture/processes-and-agents.md` — PTY processes, supervision, agent adapters, push rules, session memory
- `docs/architecture/mcp-server.md` — built-in MCP server, auth, tools; read when adding a tool
- `docs/architecture/jobs.md` — jobs: states, thread, dispatch, delivery, lifecycle, office, overlap, intake, agent tools, store and events
- `docs/architecture/todos.md` — per-project to-dos
- `docs/architecture/scratchpads-and-worktrees.md` — shared notes, managed worktrees
- `docs/architecture/git-board.md` — issues and PRs/MRs board, cache
- `docs/architecture/helpers.md` — helpers, the agents of jobs without a project: kinds, launch, cap, ending
- `docs/architecture/routines.md` — routines: asking an agent for one, the schedule, a run and what becomes of it, the lock on the tools the user chose
- `docs/architecture/assistant-rules-and-check.md` — the assistant's settings, the user's rules, notifications, the routine Slack/Teams check
- `docs/architecture/routines-inventory.md` — routines: which MCP servers, tools and skills a place has, which tools only read
- `docs/architecture/wsl-backend.md` — Windows WSL-backend mode, path translation
- `docs/architecture/tauri-ipc-contract.md` — Tauri commands, events, wire casing; read when adding a command
- `docs/architecture/podium-yml.md` — `podium.yml` format
- `docs/architecture/terminal-and-activity.md` — frontend terminal, agent activity, window chrome
- `docs/architecture/floor-mode.md` — Floor mode: stores, camera, rooms, Esc and terminal rules

## Rules

- **Layering:** all orchestration logic lives in `podium-core`, which compiles without Tauri. `src-tauri` only (de)serializes and forwards.
- **Skeleton changes** (workspace shape, design tokens, conventions) also get a PR against rust-base.
- **Security:**
  - The MCP bearer token is never logged and never crosses the Tauri IPC bridge. It reaches agents only through 0600 config files.
  - Never log terminal output or process command lines above `DEBUG`.
  - A new process's `cwd` is validated against the project root.
  - Stopping a process kills its whole process group.
- **Casing:** wire casing is fixed (`docs/architecture/tauri-ipc-contract.md`). Change `src/ipc/types.ts` together with the Rust types.
- **Motion:** only the `--dur-*` and `--ease-*` tokens; animate `transform` and `opacity`; keep the reduced-motion guard working.
- **Code:** `#![forbid(unsafe_code)]` in every crate; clippy with `-D warnings` and `cargo fmt` must pass. Comment the why, not the what.
- **Tests:** in the same change as the behaviour, next to similar tests. Core logic: Rust unit tests; PTY, MCP and supervision: `crates/podium-core/tests/`; a new MCP tool: a `tools/list` and a round-trip check; frontend: a Vitest file beside the component. Fictitious data only. Run the relevant suite before you report done.
- **Docs:** if a user can see or do something new, update `README.md` in the same change. Internal changes go in `docs/architecture/`. The maintainer records the media in `docs/media/`: say when one is out of date.

## Build and test

`just` lists the recipes; most are shared (see above).

- Worktrees share the main checkout's `target/`, so builds in different worktrees wait for each other.
- A debug build (`just dev`, `just dev-signed`) runs safely beside the installed app: its data, MCP files and logs are under `com.podium.app.dev`, and it starts nothing by itself (no routines, no Slack/Teams check; "Run now" works). Its agents are real.
- To try a change in the real app, run `PODIUM_DRIVE=1 just dev` in the background and work it with `scripts/drive/run.sh [--shot out.png] < step.js`, a step being `export default async ({ user, find, sleep }) => …` in the app's window. Do it for every change a user can see. Use a made-up project, not one of the user's.
- `just dev` is signed anew on every rebuild, so macOS asks for the keychain each run. The `*-signed` recipes avoid that, without hot reload. `just install-signed` installs into `/Applications`.
- Core integration tests use real PTYs and run in plain `cargo test`, no Docker. `just test-integration` is for Windows with WSL only.
- CI does not build macOS on a PR: breakage there shows up at release.

## Git and releases

- Every code change goes through a branch and a PR, never straight to `main`. No GitHub issue needed: the PR explains what and why.
- Never add a `Co-Authored-By` trailer.
- **Merging is releasing.** Get explicit confirmation from the user before you merge (`gh pr merge N --squash`).
- `build.yml` must keep its name: the release starts it. Release setup, including the deploy key, is in the rust-base README.
