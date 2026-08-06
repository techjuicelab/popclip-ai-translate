#!/bin/bash
# Verifies the extension, then builds the two shareable forms into dist/:
#
#   AITranslate.popclipextz  — zipped package. Double-click to install.
#   AITranslate.popcliptxt   — snippet. The same code as one plain-text file;
#                              open it with PopClip to install.
#
# Usage: ./build.sh

set -euo pipefail
cd "$(dirname "$0")"

PKG="AITranslate.popclipext"
SRC="$PKG/Config.ts"
OUT="dist"
POPCLIP=/Applications/PopClip.app/Contents/MacOS/PopClip

# --- verify ------------------------------------------------------------------

echo "typecheck…"
npx --no-install tsc --noEmit

echo "behaviour tests…"
node test.mjs >/dev/null

# The only way to confirm PopClip really loads the module, really resolves
# axios, and really gets the action shape it expects.
if [ -x "$POPCLIP" ]; then
  echo "PopClip environment tests…"
  "$POPCLIP" run "$SRC" test | grep -q "all checks passed" \
    || { echo "PopClip self-test failed — run 'npm run test:popclip'"; exit 1; }
else
  echo "PopClip not found at $POPCLIP — skipping environment tests" >&2
fi

# --- package -----------------------------------------------------------------

rm -rf "$OUT"
mkdir -p "$OUT"

# -X keeps out the extra macOS attributes; xattr strips quarantine flags.
xattr -cr "$PKG"
zip -qrX "$OUT/AITranslate.popclipextz" "$PKG" -x '.*' -x '__MACOSX'

# --- snippet -----------------------------------------------------------------

# A snippet is the same module with its config in a comment header — which
# Config.ts already has. The only difference is that the snippet text *is* the
# module, so it has to say so.
python3 - <<'PY'
source = open("AITranslate.popclipext/Config.ts").read()
lines = source.splitlines()

header_end = 0
while header_end < len(lines) and lines[header_end].startswith("//"):
    header_end += 1

if header_end == 0 or lines[0].strip() != "// #popclip":
    raise SystemExit("Config.ts is missing its #popclip header")

snippet = "\n".join(
    lines[:header_end] + ["// language: typescript", "// module: true"] + lines[header_end:]
)
snippet += "\n"

# A snippet is one text file and cannot carry icon.png, so the mark it draws
# — the letters A and 가 — becomes a text icon instead.
snippet = snippet.replace("// icon: icon.png", '// icon: "A가"')
snippet = snippet.replace('icon: "icon.png",', 'icon: "A가",')
if "icon.png" in snippet:
    raise SystemExit("snippet still references a file icon")

with open("dist/AITranslate.popcliptxt", "w") as f:
    f.write(snippet)

print(f"snippet: {len(snippet)} chars, {header_end + 2} header lines")
PY

# The snippet must still pass the same behaviour tests it was derived from.
node test.mjs dist/AITranslate.popcliptxt >/dev/null \
  || { echo "snippet failed the behaviour tests"; exit 1; }

echo
ls -lh "$OUT"
echo
echo "Install locally:  open dist/AITranslate.popclipextz"
# Release: gh release create v<version> dist/*.popclipextz dist/*.popcliptxt — the tag IS the deployment; the updater compares release tags.
