# CLAUDE.md — Selene

Selene is a cross-platform desktop SQL editor in Rust + Tauri with a React
frontend: SQL Server first, other databases behind Cargo features. macOS-first,
Windows is also built and released. The code is the source of truth for commands,
types and file layout; this file holds only what the code does not tell you.

Rules for CI, labels, releases and the shared recipes are in the root [CLAUDE.md](../../CLAUDE.md).

## Windows-sensitive spots

For the `windows` label:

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

`just` lists the recipes; most are shared (`ci/common.just`). Own recipes: `drivers-check` (other drivers) and `test-integration` (Docker; real MSSQL, PostgreSQL, MySQL and MongoDB).

- Worktrees share the main checkout's `target/`, so builds in different worktrees wait for each other.
- `just dev` is signed anew on every rebuild, so macOS asks for the keychain each run. `just dev-signed` avoids that, without hot reload; it needs a self-signed code-signing certificate named `Selene Dev`.
- Don't assume port 1433 is free for a local test server.

## Git and releases

- Every code change goes through a branch and a PR, never straight to `main`. No GitHub issue needed: the PR explains what and why.
- Never add a `Co-Authored-By` trailer.
- **Merging is releasing.** Get explicit confirmation from the user before you merge.
