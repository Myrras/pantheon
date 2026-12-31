#!/bin/sh
# Run a step in the dev app and print what it returned. The step comes on stdin:
#   export default async ({ user, find, sleep }) => { ... }
# `run.sh --shot out.png` also takes a picture of the window (macOS), which may
# be behind others.
set -eu
cd "$(dirname "$0")/../.."
shot=
[ "${1:-}" = --shot ] && shot=$2
rm -f .podium/drive/result.json
cat > .podium/drive/step.tmp
mv .podium/drive/step.tmp .podium/drive/step.js
n=0
until [ -f .podium/drive/result.json ]; do
  n=$((n + 1))
  [ $n -gt 600 ] && { echo "no answer from the app within a minute" >&2; exit 1; }
  sleep 0.1
done
cat .podium/drive/result.json
echo
[ -z "$shot" ] && exit
id=$(swift - <<'SWIFT'
import CoreGraphics
let all = CGWindowListCopyWindowInfo([.excludeDesktopElements], kCGNullWindowID) as! [[String: Any]]
for w in all where w["kCGWindowName"] as? String == "Podium (dev)" {
    print(w["kCGWindowNumber"]!)
    break
}
SWIFT
)
[ -n "$id" ] || { echo "no Podium (dev) window" >&2; exit 1; }
screencapture -x -o -l "$id" "$shot"
