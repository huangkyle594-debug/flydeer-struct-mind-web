#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "错误：当前目录不是 git 仓库"
  exit 1
fi

branch="feature-$(date +%Y%m%d%H%M%S)"

git checkout -b "$branch"

echo "已切换到分支：$branch"
