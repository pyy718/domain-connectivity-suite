#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

mkdir -p output

DEFAULT_CONCURRENCY=1
DEFAULT_THRESHOLD=85

echo "请输入并发量，直接回车使用默认值 ${DEFAULT_CONCURRENCY}:"
read -r INPUT_CONCURRENCY
if [[ -z "${INPUT_CONCURRENCY}" ]]; then
  INPUT_CONCURRENCY="${DEFAULT_CONCURRENCY}"
fi

echo "请输入阈值，直接回车使用默认值 ${DEFAULT_THRESHOLD}:"
read -r INPUT_THRESHOLD
if [[ -z "${INPUT_THRESHOLD}" ]]; then
  INPUT_THRESHOLD="${DEFAULT_THRESHOLD}"
fi

node "$SCRIPT_DIR/url_connectivity_from_txt.js" \
  "$SCRIPT_DIR/url.txt" \
  "$SCRIPT_DIR/output" \
  --concurrency "$INPUT_CONCURRENCY" \
  --threshold "$INPUT_THRESHOLD"

echo ""
echo "检测完成，结果已输出到 output 目录。"
echo "按回车键退出..."
read
