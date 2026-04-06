#!/bin/zsh
set -euo pipefail

BASE_DIR='/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具'
RUNNER="$BASE_DIR/url_connectivity_from_txt.js"
INPUT="$BASE_DIR/url.txt"
OUTPUT_DIR="$BASE_DIR/output"
LOG_DIR='/Users/a123/.openclaw/workspace/logs'

CONCURRENCY="${CONCURRENCY:-2}"
THRESHOLD="${THRESHOLD:-85}"

mkdir -p "$OUTPUT_DIR" "$LOG_DIR"

cd "$BASE_DIR"

cd '/Users/a123/.openclaw/workspace'

exec /usr/bin/env node "$RUNNER" \
  "$INPUT" \
  "$OUTPUT_DIR" \
  --concurrency "$CONCURRENCY" \
  --threshold "$THRESHOLD" \
  --tg-target 'telegram:8385090056'
