#!/bin/zsh
set -euo pipefail

SCRIPT='/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/url_connectivity_from_txt.js'
INPUT='/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/url.txt'
OUTDIR='/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/output'
CONCURRENCY="${1:-3}"
THRESHOLD="${2:-85}"

node "$SCRIPT" "$INPUT" "$OUTDIR" --concurrency "$CONCURRENCY" --threshold "$THRESHOLD" --no-tg
