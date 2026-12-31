#!/usr/bin/env bash
set -euo pipefail

REPO_OWNER="Orman87"
REPO_NAME="orman-baileys"
FOLDER_PATH="/storage/emulated/0/aa/ORMAN AI/orman-baileys/"
GIT_USER="Orman87"
GIT_EMAIL="kubuyaorman87@gmail.com"
COMMIT_MSG="Kevin"

: "${GITHUB_TOKEN:?Set GITHUB_TOKEN first: export GITHUB_TOKEN=github_pat_xxx}"

REPO_URL="https://github.com/${REPO_OWNER}/${REPO_NAME}.git"
AUTH_URL="https://${GIT_USER}:${GITHUB_TOKEN}@github.com/${REPO_OWNER}/${REPO_NAME}.git"

[ -d "$FOLDER_PATH" ] || { echo "Folder not found: $FOLDER_PATH"; exit 1; }
cd "$FOLDER_PATH"

git config --global --add safe.directory "$FOLDER_PATH"
git config --global user.name "$GIT_USER"
git config --global user.email "$GIT_EMAIL"
git config --global init.defaultBranch main

if [ ! -d .git ]; then
  git init
fi

git add -A

if git diff --cached --quiet; then
  echo "No changes to commit."
else
  git commit -m "$COMMIT_MSG"
fi

git remote remove origin 2>/dev/null || true
git remote add origin "$REPO_URL"

git push -u "$AUTH_URL" main --force

echo "Upload complete!"O

