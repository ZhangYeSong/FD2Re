#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SRC_DIR="/Users/lvshitou/Projects/fd2re"

cp "${SRC_DIR}/更新日志（建议阅读）.md" "${SCRIPT_DIR}/content/changelog.md"

cd "${SCRIPT_DIR}"

git add "content/changelog.md"

if git diff --cached --quiet; then
  echo "No changes to commit."
  exit 0
fi

git commit -m "Update 更新日志"
git push
