#!/usr/bin/env bash
set -uo pipefail

GH="${GH:-gh}"
ZERO_SHA_PATTERN='^0+$'
BLOCKED=0

if ! command -v "$GH" > /dev/null 2>&1; then
  echo "pre-push: gh is not installed, so pushes to branches whose PR already merged are not being blocked" >&2
  cat > /dev/null
  exit 0
fi

REMOTE_URL="${2:-}"
GITHUB_REMOTE_PATTERN='^(https://([^/@]+@)?github\.com/|(ssh://)?git@github\.com[:/])([^/]+/[^/]+)$'
if [[ ! "$REMOTE_URL" =~ $GITHUB_REMOTE_PATTERN ]]; then
  cat > /dev/null
  exit 0
fi
REPO="${BASH_REMATCH[4]%.git}"
LOOKUP_ERROR=$(mktemp)
trap 'rm -f "$LOOKUP_ERROR"' EXIT

own_prs() {
  "$GH" pr list --repo "$REPO" --head "$branch" --state "$1" --limit "$2" \
    --json url,state,createdAt,isCrossRepository \
    --jq "map(select(.isCrossRepository | not)) | $3" 2> "$LOOKUP_ERROR"
}

while read -r _local_ref local_sha remote_ref _remote_sha; do
  [[ "$local_sha" =~ $ZERO_SHA_PATTERN ]] && continue
  [[ "$remote_ref" == refs/heads/* ]] || continue
  branch="${remote_ref#refs/heads/}"
  [[ "$branch" =~ ^(main|master|production|release-.*)$ ]] && continue

  if ! open_prs=$(own_prs open 1000 'map(select(.state == "OPEN")) | length') ||
    ! merged=$(own_prs all 100 'sort_by(.createdAt) | last | select(.state == "MERGED") | .url'); then
    echo "pre-push: could not look up PRs for ${branch}, so it was not checked for an already-merged PR: $(cat "$LOOKUP_ERROR")" >&2
    continue
  fi
  [[ "$open_prs" =~ ^[1-9][0-9]*$ ]] && continue

  if [ -n "$merged" ]; then
    BLOCKED=1
    cat >&2 << EOF

pre-push: refusing to push to ${branch}. Its PR already merged: ${merged}
GitHub deleted the branch on merge, so this push would recreate it and the commits would never reach main.
Put the commits on a fresh branch from origin/main and open a new PR instead:

  git switch -c <new-branch> origin/main
  git cherry-pick <commits>

EOF
  fi
done

exit "$BLOCKED"
