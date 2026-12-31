#!/usr/bin/env python3
"""Decides per app what CI tests, what a PR needs and what a merge releases.

  monorepo.py plan [BASE]            matrix of the apps to test: changed since BASE
                                     (all without BASE); with PENDING=1 also those
                                     with something to release
  monorepo.py integration [APP]      matrix for the nightly integration tests
  monorepo.py pending                apps with entries under `## [Unreleased]`
  monorepo.py check-pr BASE LABELS   exit 1 when the PR's labels (JSON array) and
                                     changelogs don't fit together
  monorepo.py next APP X.Y.Z LABELS  the version after X.Y.Z (labels: one per line)
  monorepo.py title APP              the app's display name

Settings per app are in ci/apps.json. Run it from the repo root.
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

APPS = json.loads(Path("ci/apps.json").read_text())
BUMPS = ("patch", "minor", "major")
# Shared files that cannot break an app. Any other file outside apps/ tests all apps.
HARMLESS = re.compile(
    r"^([^/]+\.md|\.editorconfig|\.gitignore|\.github/(CODEOWNERS|dependabot\.yml))$"
)


def changed_files(base):
    out = subprocess.run(
        ["git", "diff", "--name-only", "-z", f"{base}...HEAD"],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return [f for f in out.split("\0") if f]


def affected(files):
    """The apps a change to `files` can break, in the order of apps.json."""
    hit = set()
    for f in files:
        parts = f.split("/")
        if parts[0] == "apps" and len(parts) > 2:
            hit.add(parts[1])
        elif not HARMLESS.match(f):
            return list(APPS)
    return [a for a in APPS if a in hit]


def has_entries(app):
    body, inside = [], False
    for line in Path(f"apps/{app}/CHANGELOG.md").read_text().splitlines():
        if line == "## [Unreleased]":
            inside = True
        elif inside and line.startswith("## "):
            break
        elif inside:
            body.append(line)
    if not inside:
        sys.exit(f"apps/{app}/CHANGELOG.md has no '## [Unreleased]' heading")
    return any(line.startswith("- ") for line in body)


def bumps_for(app, labels):
    return [b for b in BUMPS if f"{app}:{b}" in labels]


def pr_errors(labels, with_entry):
    """What is wrong with a PR, given its labels and the apps it adds an entry for."""
    labelled = [a for a in APPS if bumps_for(a, labels)]
    if "no-release" in labels:
        if labelled:
            return [f"no-release doesn't go with a release label ({', '.join(labelled)})."]
        if with_entry:
            return [
                "no-release doesn't go with a new changelog entry: the next merge would "
                f"release it ({', '.join(with_entry)})."
            ]
        return []
    if not labelled and not with_entry:
        return [
            "Add a release label for each app this PR releases, such as podium:patch, "
            "or no-release when it releases nothing."
        ]
    errors = []
    for app in APPS:
        bumps = bumps_for(app, labels)
        if len(bumps) > 1:
            errors.append(f"{app} has more than one release label: {', '.join(bumps)}.")
        if bumps and app not in with_entry:
            errors.append(
                f"{app}:{bumps[0]} needs an entry under '## [Unreleased]' in apps/{app}/CHANGELOG.md."
            )
        if not bumps and app in with_entry:
            errors.append(
                f"apps/{app}/CHANGELOG.md has a new entry, so add {app}:patch, {app}:minor or {app}:major."
            )
    return errors


def next_version(app, version, labels):
    major, minor, patch = map(int, version.split("."))
    bumps = bumps_for(app, labels)
    if "major" in bumps:
        return f"{major + 1}.0.0"
    if "minor" in bumps:
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


def plan(apps):
    return [
        {
            "app": a,
            "windowsTests": APPS[a]["windowsTests"],
            "extraRecipe": APPS[a].get("extraRecipe", ""),
        }
        for a in apps
    ]


def integration(app):
    if app and app not in APPS:
        sys.exit(f"unknown app: {app}")
    defaults = {"runner": "ubuntu-latest", "apt": "", "wslDistro": "", "wslPackages": "", "env": ""}
    return [
        {"app": a, **defaults, **APPS[a].get("integration", {})} for a in APPS if app in ("", a)
    ]


def main(argv):
    command, args = argv[0], argv[1:]
    if command == "plan":
        base = args[0] if args else ""
        apps = set(affected(changed_files(base)) if base else APPS)
        if os.environ.get("PENDING"):
            apps |= {a for a in APPS if has_entries(a)}
        print(json.dumps(plan([a for a in APPS if a in apps])))
    elif command == "integration":
        print(json.dumps(integration(args[0] if args else "")))
    elif command == "pending":
        print("\n".join(a for a in APPS if has_entries(a)))
    elif command == "check-pr":
        files = changed_files(args[0])
        with_entry = [a for a in APPS if f"apps/{a}/CHANGELOG.md" in files and has_entries(a)]
        errors = pr_errors(json.loads(args[1]), with_entry)
        for e in errors:
            print(f"::error::{e}")
        sys.exit(1 if errors else 0)
    elif command == "next":
        print(next_version(args[0], args[1], args[2].splitlines()))
    elif command == "title":
        print(APPS[args[0]]["title"])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:] or ["help"])
