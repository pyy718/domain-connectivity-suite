#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具"
NODE_BIN="/opt/homebrew/bin/node"
INPUT_FILE="$SCRIPT_DIR/url.txt"
OUTPUT_DIR="$SCRIPT_DIR/output"
RUNNER="$SCRIPT_DIR/url_connectivity_from_txt.js"
LOG_DIR="/Users/a123/.openclaw/workspace/logs"
LOG_FILE="$LOG_DIR/domain_connectivity_cron.log"
EXPORT_DIR="/Users/a123/.openclaw/workspace/exports"
CONCURRENCY="${CONNECTIVITY_CONCURRENCY:-3}"
THRESHOLD="${CONNECTIVITY_THRESHOLD:-85}"

mkdir -p "$OUTPUT_DIR" "$LOG_DIR" "$EXPORT_DIR"

if [[ ! -x "$NODE_BIN" ]]; then
  NODE_BIN="$(command -v node)"
fi

if [[ -z "${NODE_BIN:-}" || ! -x "$NODE_BIN" ]]; then
  echo "[$(date '+%F %T')] node not found" >> "$LOG_FILE"
  exit 1
fi

if [[ ! -f "$RUNNER" ]]; then
  echo "[$(date '+%F %T')] runner not found: $RUNNER" >> "$LOG_FILE"
  exit 1
fi

if [[ ! -f "$INPUT_FILE" ]]; then
  echo "[$(date '+%F %T')] input not found: $INPUT_FILE" >> "$LOG_FILE"
  exit 1
fi

cd "$SCRIPT_DIR"

echo "[$(date '+%F %T')] start connectivity run concurrency=$CONCURRENCY threshold=$THRESHOLD" >> "$LOG_FILE"
"$NODE_BIN" "$RUNNER" "$INPUT_FILE" "$OUTPUT_DIR" --concurrency "$CONCURRENCY" --threshold "$THRESHOLD" --no-tg >> "$LOG_FILE" 2>&1
STATUS=$?
echo "[$(date '+%F %T')] finish connectivity run status=$STATUS" >> "$LOG_FILE"

if [[ $STATUS -eq 0 ]]; then
  LATEST_OUTPUT="$(ls -1t "$OUTPUT_DIR"/域名连通*.txt 2>/dev/null | head -n 1 || true)"
  if [[ -n "${LATEST_OUTPUT:-}" && -f "$LATEST_OUTPUT" ]]; then
    STAGED_OUTPUT="$EXPORT_DIR/$(basename "$LATEST_OUTPUT")"
    cp "$LATEST_OUTPUT" "$STAGED_OUTPUT"
    echo "[$(date '+%F %T')] staged result file: $STAGED_OUTPUT" >> "$LOG_FILE"
    printf 'RESULT_TXT=%s\n' "$LATEST_OUTPUT"
    printf 'STAGED_TXT=%s\n' "$STAGED_OUTPUT"
  else
    echo "[$(date '+%F %T')] no output txt found under $OUTPUT_DIR" >> "$LOG_FILE"
  fi
fi

exit $STATUS
