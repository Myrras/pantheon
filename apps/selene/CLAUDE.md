# CLAUDE.md — Selene

Selene is a cross-platform desktop SQL editor in Rust + Tauri with a React
frontend: SQL Server first, other databases behind Cargo features. macOS-first,
Windows is also built and released. The code is the source of truth for commands,
types and file layout; this file holds only what the code does not tell you.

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

## Windows-sensitive spots

For the `windows` label above:

- `src-tauri/src/main.rs`, `src-tauri/src/lib.rs` (macOS-only menu), `src-tauri/tauri.windows.conf.json`, the custom title bar in `src/App.tsx`
- paths: `src-tauri/src/commands/fs.rs` (`dunce`, allowed roots), `commands/export.rs`, `commands/import.rs`, `commands/multi.rs`, SQLite file paths
- `keyring` backends: `crates/selene-core/Cargo.toml`, `secret.rs`, `secrets/`

Windows CI tests `-p selene-core` only; the Tauri shell is just compiled and linted there.

## Architecture rules

- **Layering:** all database, query, import and export logic lives in `crates/selene-core`, which has no Tauri dependency. `src-tauri` is a thin IPC and state layer, `src/` only presents.
- **New database driver:** a `driver/<name>/` module, a Cargo feature, a `DriverId` variant and an arm in `driver_for()`. No IPC or frontend change needed.
- **Values:** `CellValue` is driver-neutral. Decimals are strings, unknown types become `Unsupported`; never lose precision silently.
- **Cancel:** race every blocking await against the `CancelToken` (`CancelToken::bound`). After a cancel mid-query the session gets a new connection.
- **Casing on the wire:** IPC envelopes, events and import options are camelCase; core domain types (`Column`, `ConnectionSpec`, `ColumnInfo`, `ImportSummary`, …) stay snake_case. The TypeScript types in `src/ipc/` are written by hand: change them together with the Rust side.
- **Results grid:** cells read straight from the row buffer, which is mutated in place. Don't route them through TanStack's row model: it goes stale on append.
- **Skeleton changes** (workspace shape, design tokens, conventions) also get a PR against rust-base.

## Security

- Passwords and tokens live only in the OS keychain, wrapped in `Secret`. Never on disk, never in logs.
- Never log SQL text, file contents or row data above `DEBUG`. IPC errors are sanitized in `src-tauri/src/error.rs`.
- The SQL guard is enforced in the backend: a blocked query on a read-only connection never runs. CSV import is refused there too.
- **MCP server** (`src-tauri/src/mcp/`): off by default, `127.0.0.1` only, every request needs the bearer token. Access is per connection (`ConnectionSpec.mcp`), read from the store and checked again on every call. Write queries never run on a read-only connection; without `allow_writes` anything but an `Info` guard verdict is refused. `run_query` uses its own connection, never one of a tab.
- User values are bound parameters; spliced SQL identifiers are bracket-quoted.
- Keep `tiberius` on `rustls`. `native-tls` fails the handshake with SQL Server's self-signed certificate on macOS.
- Tests and fixtures use fictitious data only.

## Conventions

- `#![forbid(unsafe_code)]` in every crate; clippy with `-D warnings` and `cargo fmt` must pass. Comment the why, not the what.
- **Motion:** new UI animates in and out (`usePresence` in `src/lib/motion.ts`) with the `--dur-*` and `--ease-*` tokens, never raw values. Animate only `transform` and `opacity`, never per row in the results grid, and respect reduced motion. No animation library.
- **Settings:** when a feature adds a default, threshold, toggle or shortcut, ask the user whether it belongs in `SettingsModal`. New fields go in `DEFAULTS` in `src/state/settingsStore.ts`.

## Build and test

`just` lists the recipes; most are shared (see above). Own recipes: `drivers-check` (other drivers) and `test-integration` (Docker; real MSSQL, PostgreSQL, MySQL and MongoDB).

- Worktrees share the main checkout's `target/`, so builds in different worktrees wait for each other.
- In a worktree, symlink `node_modules` to the main checkout instead of running `pnpm install`: a second install breaks the jest-dom matchers.
- `just dev` is signed anew on every rebuild, so macOS asks for the keychain each run. `just dev-signed` avoids that, without hot reload; it needs a self-signed code-signing certificate named `Selene Dev`.
- Don't assume port 1433 is free for a local test server.

## Git and releases

- Every code change goes through a branch and a PR, never straight to `main`. No GitHub issue needed: the PR explains what and why.
- Never add a `Co-Authored-By` trailer.
- **Merging is releasing.** Get explicit confirmation from the user before you merge.
- `build.yml` must keep its name: the release starts it. Release setup, including the deploy key, is in the rust-base README.
