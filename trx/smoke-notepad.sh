#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dir="$(cd "${1:?Usage: bash trx/smoke-notepad.sh EXTRACTED_ARTIFACT_DIR [PORT]}" && pwd)"
port="${2:-8000}"
for f in boxedwine.html boxedwine.js boxedwine.wasm boxedwine-shell.js boxedwine.css fsfs.js SHA256SUMS; do
  test -s "$dir/$f" || { echo "Missing: $f" >&2; exit 1; }
done
(cd "$dir" && sha256sum --check SHA256SUMS)
if [[ ! -f "$dir/boxedwine.zip" ]]; then
  bash "$repo/trx/install-wine.sh" "$dir"
fi
if [[ -f "$dir/WINE-SHA256SUM" ]]; then
  (cd "$dir" && sha256sum --check WINE-SHA256SUM)
else
  echo "Existing Wine filesystem has no installer checksum; compatibility unverified." >&2
fi
python3 - "$dir/boxedwine.zip" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    if not z.namelist() or z.testzip() is not None:
        raise SystemExit("Invalid Wine ZIP")
PY
echo "Open http://127.0.0.1:$port/boxedwine.html?p=notepad"
echo "PASS only if Wine Notepad opens and accepts typed text. Server startup alone is not a pass."
exec node "$repo/project/emscripten/server.mjs" --root "$dir" --port "$port" --host 127.0.0.1
