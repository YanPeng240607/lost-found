#!/bin/zsh -l
set -eu
cd -- "${0:A:h}"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "请先安装 Node.js 24（包含 npm），再打开此脚本。"
  exit 1
fi
exec node ./start-demo.cjs --open
