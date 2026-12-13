#!/usr/bin/env bash
set -euo pipefail
dir="${1:?Usage: bash trx/install-wine.sh PATH_TO_EXTRACTED_ENGINE}"
test -s "$dir/boxedwine.wasm"
test -s "$dir/boxedwine.html"
url=https://boxedwine.org/v2/60/TinyCore15Wine11.0.zip
tmp=$(mktemp "$dir/.wine.XXXXXX")
trap 'rm -f "$tmp"' EXIT
curl --fail --location --retry 3 "$url" -o "$tmp"
python3 - "$tmp" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    if not z.namelist():
        raise SystemExit("Empty Wine filesystem")
    bad = z.testzip()
    if bad:
        raise SystemExit("Corrupt ZIP member: " + bad)
PY
if test -e "$dir/boxedwine.zip"; then
    echo "Existing boxedwine.zip preserved; remove manually to replace." >&2
    exit 1
fi
mv "$tmp" "$dir/boxedwine.zip"
(cd "$dir" && sha256sum boxedwine.zip > WINE-SHA256SUM)
echo "Wine v60 installed. Compatibility must be verified by launching Notepad."
