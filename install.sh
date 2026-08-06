#!/bin/bash
# install.sh — one-shot setup for the AI Translate PopClip extension and its
# semi-automatic daily updater. Safe to re-run: it refreshes everything.
#
#   1. Downloads the latest release package and opens it — PopClip shows its
#      install window (installing always goes through PopClip's own prompt).
#   2. Installs updater/check-update.sh and a LaunchAgent that runs it once
#      a day (notification + install window when a newer release appears).
#   3. Records the installed tag, so the daily check only reacts to releases
#      newer than this one.
#
# Usage:
#   git clone https://github.com/techjuicelab/popclip-ai-translate.git
#   cd popclip-ai-translate && ./install.sh

set -euo pipefail
cd "$(dirname "$0")"

REPO="techjuicelab/popclip-ai-translate"
ASSET="AITranslate.popclipextz"
LABEL="com.techjuice.popclip-ai-translate.updater"

SUPPORT_DIR="$HOME/Library/Application Support/TechJuice"
UPDATER_DIR="$SUPPORT_DIR/popclip-ai-translate"
SCRIPT_DST="$UPDATER_DIR/check-update.sh"
STATE_FILE="$SUPPORT_DIR/popclip-ai-translate.state"
CACHE_DIR="$HOME/Library/Caches/TechJuice/popclip-ai-translate"
LOG_DIR="$HOME/Library/Logs/TechJuice"
LOG_FILE="$LOG_DIR/popclip-ai-translate-updater.log"
AGENT_DIR="$HOME/Library/LaunchAgents"
AGENT_FILE="$AGENT_DIR/$LABEL.plist"

[ -f "updater/check-update.sh" ] && [ -f "updater/$LABEL.plist" ] || {
  echo "updater/ 파일을 찾을 수 없습니다 — 저장소 루트에서 실행해 주세요." >&2
  exit 1
}

[ -d /Applications/PopClip.app ] || {
  echo "PopClip이 설치되어 있지 않습니다. https://www.popclip.app 에서 먼저 설치해 주세요." >&2
  exit 1
}

# --- latest release ----------------------------------------------------------

echo "최신 릴리스를 확인하는 중…"
api_json=$(curl -fsSL --max-time 30 \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$REPO/releases/latest") || {
  echo "GitHub 릴리스 조회에 실패했습니다. 네트워크 연결을 확인해 주세요." >&2
  exit 1
}

# Same dependency-free parse as check-update.sh (no jq, no python3).
latest_tag=$(printf '%s' "$api_json" \
  | tr ',{' '\n\n' \
  | sed -n 's/^[[:space:]]*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
  | head -n 1)
[[ "$latest_tag" =~ ^v[0-9][A-Za-z0-9.-]*$ ]] || {
  echo "릴리스 태그를 읽지 못했습니다." >&2
  exit 1
}
echo "최신 릴리스: $latest_tag"

# --- download and open (PopClip's install prompt) ----------------------------

# Trusted channel only: HTTPS + github.com + this repository's releases.
url="https://github.com/$REPO/releases/download/$latest_tag/$ASSET"
mkdir -p "$CACHE_DIR"
curl -fSL --progress-bar --max-time 300 -o "$CACHE_DIR/$ASSET" "$url" || {
  echo "다운로드에 실패했습니다: $url" >&2
  exit 1
}
[ "$(head -c 2 "$CACHE_DIR/$ASSET")" = "PK" ] || {
  echo "받은 파일이 확장 패키지가 아닙니다." >&2
  exit 1
}

open "$CACHE_DIR/$ASSET"
echo "PopClip 설치 창이 열렸습니다 — Install을 눌러 주세요."

# --- updater: script + LaunchAgent -------------------------------------------

mkdir -p "$UPDATER_DIR" "$LOG_DIR" "$AGENT_DIR"
install -m 755 "updater/check-update.sh" "$SCRIPT_DST"

sed -e "s|__CHECK_UPDATE_SH__|$SCRIPT_DST|g" \
    -e "s|__LOG_FILE__|$LOG_FILE|g" \
    "updater/$LABEL.plist" > "$AGENT_FILE"
plutil -lint -s "$AGENT_FILE"

uid=$(id -u)
launchctl bootout   "gui/$uid" "$AGENT_FILE" 2>/dev/null || true
launchctl enable    "gui/$uid/$LABEL"        2>/dev/null || true
if launchctl bootstrap "gui/$uid" "$AGENT_FILE" 2>/dev/null; then
  echo "자동 업데이트 확인이 등록되었습니다 (매일 1회)."
else
  # The plist sits in ~/Library/LaunchAgents, so launchd picks it up at the
  # next login even when immediate bootstrap fails (e.g. over plain SSH).
  echo "경고: LaunchAgent 즉시 등록에 실패했습니다. 다음 로그인부터 활성화됩니다." >&2
fi

# --- state: the tag installed right now --------------------------------------

printf '%s\n' "$latest_tag" > "$STATE_FILE"

echo "완료 — 설치한 버전: $latest_tag"
echo "새 릴리스가 나오면 알림과 함께 PopClip 설치 창이 열립니다."
