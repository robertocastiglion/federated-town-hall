#!/usr/bin/env bash
# Publishes a clean snapshot of `main` to the public GitHub repository.
#
# The local repository keeps the full history and the private working notes
# (STATO.md). The public branch gets one new commit per publish, with the tree of
# `main` minus the private files, signed with the GitHub noreply address.
#
#   bash tools/publish-public.sh "Short description of this update"
set -euo pipefail

PRIVATE_FILES=("STATO.md")
REMOTE="${PUBLIC_REMOTE:-public}"
MESSAGE="${1:-Update}"

cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or stash your changes first." >&2
  exit 1
fi

# Tree of main without the private files, built in a throwaway index.
tmp_index="$(mktemp)"
trap 'rm -f "$tmp_index"' EXIT
GIT_INDEX_FILE="$tmp_index" git read-tree main
for f in "${PRIVATE_FILES[@]}"; do
  GIT_INDEX_FILE="$tmp_index" git rm --cached --quiet --ignore-unmatch -- "$f"
done
tree="$(GIT_INDEX_FILE="$tmp_index" git write-tree)"

# Author: GitHub noreply address of the logged-in account.
login="$(gh api user --jq .login)"
id="$(gh api user --jq .id)"
name="$(git config user.name)"
email="${id}+${login}@users.noreply.github.com"

parent_args=()
if git rev-parse --verify --quiet refs/heads/public >/dev/null; then
  if [ "$(git rev-parse public^{tree})" = "$tree" ]; then
    echo "Nothing new to publish."
    exit 0
  fi
  parent_args=(-p "$(git rev-parse public)")
fi

commit="$(GIT_AUTHOR_NAME="$name" GIT_AUTHOR_EMAIL="$email" \
  GIT_COMMITTER_NAME="$name" GIT_COMMITTER_EMAIL="$email" \
  git commit-tree "$tree" "${parent_args[@]}" -m "$MESSAGE")"
git update-ref refs/heads/public "$commit"
git push "$REMOTE" public:main
echo "Published $commit to $REMOTE/main."
