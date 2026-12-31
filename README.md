# Pantheon

Four desktop apps in Rust, Tauri 2 and React, with one CI, one set of recipes and one lockfile for the frontends.

| App | What it is |
| --- | --- |
| [Podium](apps/podium) | Cockpit for AI coding agents |
| [Selene](apps/selene) | SQL editor |
| [Argus](apps/argus) | Review cockpit for GitLab merge requests and GitHub pull requests |
| [Iris](apps/iris) | File manager over SSH |

Installers for macOS and Windows are on the [releases page](https://github.com/Myrras/pantheon/releases).

## Development

Needs Rust, Node 22 with pnpm 10, [`just`](https://github.com/casey/just) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
pnpm install        # once, in the root: installs every app
cd apps/podium
just dev            # run the app with hot reload
just ci             # everything CI checks
just                # list all recipes
```

From the root: `just dev podium`, `just ci podium`, and `just ci-all` for all apps.

- `apps/<app>/`: an app with its own Cargo workspace, version, changelog and docs.
- `packages/config/`: the ESLint, Prettier and TypeScript settings of all apps.
- `ci/`: the shared recipes (`common.just`), the settings per app (`apps.json`) and the CI scripts.

Every app keeps its own `Cargo.lock`: Argus and Selene need different versions of SQLite, which one
Cargo workspace does not allow.

## Pull requests

CI tests only the apps a pull request changes. A change to a shared file tests all of them.

Labels:

- `app:podium` and so on: added automatically, except on pull requests from forks.
- `podium:patch`, `podium:minor` or `podium:major`: releases that app after the merge. It needs an entry
  under `## [Unreleased]` in `apps/podium/CHANGELOG.md`. A pull request can release more than one app.
- `no-release`: for a pull request that releases nothing.
- `windows`: also runs the Windows checks on the pull request. `main` always runs them.

## Releases

A merge to `main` releases every app with entries under `## [Unreleased]`: new version, tag
(`podium-v1.2.3`), GitHub Release and installers. Never set a version or tag by hand.

One-off setup of the repo:

1. `just labels` creates the labels.
2. A ruleset on `main` that requires a pull request and the checks `ci-ok` and `release-label`, with
   deploy keys on its bypass list.
3. A deploy key, so the release may push to `main`:

   ```sh
   ssh-keygen -t ed25519 -N '' -C release -f release_key
   gh repo deploy-key add release_key.pub --allow-write --title 'CI release'
   gh secret set RELEASE_DEPLOY_KEY < release_key
   rm release_key release_key.pub
   ```

4. The secret `INTEGRATION_TOKEN`, a token that can read public repos, for Argus's nightly tests.
