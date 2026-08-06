#!/bin/bash
# check-update.sh — daily update check for the AI Translate PopClip extension.
#
# Run once a day by the com.techjuice.popclip-ai-translate.updater LaunchAgent
# (installed by install.sh). PopClip only ever installs an extension through
# its own confirmation prompt, so this is a SEMI-automatic updater: it detects
# a newer GitHub release, downloads the package, posts a notification, and
# opens the file so PopClip shows its install window. The user finishes the
# update with one click on Install.
#
# Accepted limitation: the state file is advanced as soon as the install
# window has been opened. If the user cancels that window, they will not be
# asked again until the NEXT release — PopClip gives no signal about whether
# the install actually happened, so there is nothing reliable to wait for.
#
# Design rules:
#   - Exit 0 silently on every expected condition (PopClip missing, extension
#     missing, network down, asset missing): a background job must never nag.
#   - Download only over HTTPS from github.com/techjuicelab/… — the URL is
#     built from a strictly validated tag, never taken from parsed JSON.
#   - No jq. The tag is parsed with tr+sed so the script also works on a Mac
#     without Command Line Tools (there /usr/bin/python3 is a stub that pops
#     up a GUI install dialog — fatal for a background job).

set -u

REPO="techjuicelab/popclip-ai-translate"
ASSET="AITranslate.popclipextz"
IDENTIFIER="com.techjuice.popclip.ai-translate-openrouter"

POPCLIP_APP="${POPCLIP_APP:-/Applications/PopClip.app}"  # overridable for tests
POPCLIP_SUPPORT="$HOME/Library/Application Support/PopClip"
SUPPORT_DIR="$HOME/Library/Application Support/TechJuice"
STATE_FILE="$SUPPORT_DIR/popclip-ai-translate.state"
CACHE_DIR="$HOME/Library/Caches/TechJuice/popclip-ai-translate"

# --- preconditions: silently stand down when there is nothing to update ------

[ -d "$POPCLIP_APP" ] || exit 0

# Is the extension installed? Old PopClip kept packages under Extensions/;
# PopClip 2023+ stores them inside Data/PopClip.sqlite, where the identifier
# still appears as plain text. One recursive grep over the support folder
# covers both layouts — but only with -a and LC_ALL=C: without them BSD grep
# misses matches inside the sqlite file (verified on macOS 15). False
# positives from stale sqlite pages are possible but only cost one needless
# prompt.
[ -d "$POPCLIP_SUPPORT" ] || exit 0
LC_ALL=C grep -qra -- "$IDENTIFIER" "$POPCLIP_SUPPORT" 2>/dev/null || exit 0

# --- latest release tag ------------------------------------------------------

api_json=$(curl -fsSL --max-time 30 \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null) || exit 0

# Split the single-line JSON at commas and braces, then read the tag_name
# value. An occurrence inside a string (say, release notes) cannot match:
# there the quote is escaped, so its line starts with a backslash.
latest_tag=$(printf '%s' "$api_json" \
  | tr ',{' '\n\n' \
  | sed -n 's/^[[:space:]]*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
  | head -n 1)

# The tag goes into a URL and an osascript string — accept a strict shape only.
[[ "$latest_tag" =~ ^v[0-9][A-Za-z0-9.-]*$ ]] || exit 0

# --- compare with what this Mac has already seen -----------------------------

mkdir -p "$SUPPORT_DIR" 2>/dev/null || exit 0

# First run: record the current release as the baseline and stop. Someone who
# is already using the extension must not get an install window out of the
# blue; they will be prompted when the next release comes out.
if [ ! -f "$STATE_FILE" ]; then
  printf '%s\n' "$latest_tag" > "$STATE_FILE"
  exit 0
fi

known_tag=$(head -n 1 "$STATE_FILE" | tr -cd 'A-Za-z0-9.-')
[ "$latest_tag" = "$known_tag" ] && exit 0

# Act only when the release is genuinely newer (sort -V), so a deleted or
# rolled-back release cannot re-trigger the prompt.
[ "$(printf '%s\n%s\n' "$known_tag" "$latest_tag" | sort -V | tail -n 1)" = "$latest_tag" ] || exit 0

# --- download ----------------------------------------------------------------

# Deterministic URL on the only trusted channel: HTTPS + github.com + this
# repository's releases. curl follows GitHub's own redirect to its asset CDN.
url="https://github.com/$REPO/releases/download/$latest_tag/$ASSET"

mkdir -p "$CACHE_DIR" 2>/dev/null || exit 0
tmp="$CACHE_DIR/$ASSET.partial"
out="$CACHE_DIR/$ASSET"

curl -fsSL --max-time 300 -o "$tmp" "$url" 2>/dev/null || { rm -f "$tmp"; exit 0; }

# A .popclipextz is a zip archive; require the magic bytes before handing the
# file to PopClip.
[ "$(head -c 2 "$tmp" 2>/dev/null)" = "PK" ] || { rm -f "$tmp"; exit 0; }
mv -f "$tmp" "$out"

# --- notify, then hand over to PopClip ---------------------------------------

osascript -e "display notification \"새 버전 $latest_tag 이(가) 준비되었습니다. PopClip 설치 창에서 Install을 눌러 주세요.\" with title \"AI Translate 업데이트\"" >/dev/null 2>&1 || true

open "$out" >/dev/null 2>&1 || exit 0

# Advance the state only after the install window has been opened — see the
# limitation note at the top: cancelling it means no further prompt until the
# next release.
printf '%s\n' "$latest_tag" > "$STATE_FILE"
exit 0
