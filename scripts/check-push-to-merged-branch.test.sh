#!/usr/bin/env bash
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CHECK="${SCRIPT_DIR}/check-push-to-merged-branch.sh"
STUB_DIR=$(mktemp -d)
trap 'rm -rf "$STUB_DIR"' EXIT

SHA=1111111111111111111111111111111111111111
ZERO=0000000000000000000000000000000000000000
FAILURES=0

stub_gh() {
  printf '#!/usr/bin/env bash\n%s\n' "$1" > "${STUB_DIR}/gh"
  chmod +x "${STUB_DIR}/gh"
}

prs() {
  printf 'printf "%%s\\n" "$*" >> "%s/args.log"\njq_filter=""\nwhile [ $# -gt 0 ]; do [ "$1" = --jq ] && jq_filter="$2"; shift; done\necho %s | jq -r "$jq_filter"' "$STUB_DIR" "'$1'"
}

push() {
  local remote_ref="$1" local_sha="${2:-$SHA}" remote_url="${3:-git@github.com:o/r.git}"
  OUTPUT=$(echo "refs/heads/x ${local_sha} ${remote_ref} ${ZERO}" | GH="${STUB_DIR}/gh" bash "$CHECK" origin "$remote_url" 2>&1)
  STATUS=$?
}

expect() {
  local name="$1" expected="$2"
  if [ "$STATUS" != "$expected" ]; then
    echo "FAIL ${name}: expected exit ${expected}, got ${STATUS}"
    echo "$OUTPUT"
    FAILURES=$((FAILURES + 1))
    return
  fi
  echo "ok ${name}"
}

MERGED='[{"number":1,"state":"MERGED","createdAt":"2026-09-01T00:00:00Z","url":"https://github.com/o/r/pull/1","isCrossRepository":false}]'

stub_gh "$(prs "$MERGED")"
push refs/heads/feature
expect "blocks a push to a branch whose only PR merged" 1

if grep -q -- "--repo o/r .*--state open" "${STUB_DIR}/args.log" && grep -q -- "--repo o/r .*--state all" "${STUB_DIR}/args.log"; then
  echo "ok checks open PRs separately in the repository being pushed to"
else
  echo "FAIL checks open PRs separately in the repository being pushed to: $(cat "${STUB_DIR}/args.log")"
  FAILURES=$((FAILURES + 1))
fi

push refs/heads/feature "$SHA" https://github.com/o/r
expect "reads the repository from an https remote without .git" 1

push refs/heads/feature "$SHA" https://gitlab.com/o/r.git
expect "skips a remote that is not on GitHub" 0

push refs/heads/feature "$SHA" git@notgithub.com:o/r.git
expect "skips a host that only ends in github.com" 0

push refs/heads/feature "$SHA" https://github.com.evil.example/o/r.git
expect "skips a host that only starts with github.com" 0

push refs/heads/feature "$SHA" ssh://git@github.com/o/r.git
expect "reads the repository from an ssh:// remote" 1

push refs/heads/feature "$SHA" https://x-access-token:t@github.com/o/r.git
expect "reads the repository from an https remote with credentials" 1

stub_gh "$(prs '[{"number":9,"state":"MERGED","createdAt":"2026-09-01T00:00:00Z","url":"u","isCrossRepository":true}]')"
push refs/heads/feature
expect "ignores a merged PR from a fork with the same branch name" 0

stub_gh "$(prs '[{"number":1,"state":"MERGED","createdAt":"2026-09-01T00:00:00Z","url":"u","isCrossRepository":false},{"number":9,"state":"OPEN","createdAt":"2026-09-05T00:00:00Z","url":"u","isCrossRepository":true}]')"
push refs/heads/feature
expect "does not let an open fork PR unblock a merged branch" 1

stub_gh 'echo "warning: something" >&2; echo ""'
push refs/heads/feature
expect "does not mistake gh warnings for a merged PR" 0

stub_gh "$(prs '[]')"
push refs/heads/feature
expect "allows a branch with no PR" 0

stub_gh "$(prs '[{"number":1,"state":"OPEN","createdAt":"2026-09-01T00:00:00Z","url":"u","isCrossRepository":false}]')"
push refs/heads/feature
expect "allows a branch with an open PR" 0

stub_gh "$(prs '[{"number":1,"state":"MERGED","createdAt":"2026-09-01T00:00:00Z","url":"u","isCrossRepository":false},{"number":2,"state":"OPEN","createdAt":"2026-09-05T00:00:00Z","url":"u","isCrossRepository":false}]')"
push refs/heads/feature
expect "allows a reused branch once it has a new open PR" 0

stub_gh "$(prs '[{"number":1,"state":"MERGED","createdAt":"2026-09-01T00:00:00Z","url":"u","isCrossRepository":false},{"number":2,"state":"CLOSED","createdAt":"2026-09-05T00:00:00Z","url":"u","isCrossRepository":false}]')"
push refs/heads/feature
expect "allows a branch whose newest PR was closed unmerged" 0

stub_gh "$(prs '[{"number":2,"state":"CLOSED","createdAt":"2026-09-05T00:00:00Z","url":"u","isCrossRepository":false},{"number":1,"state":"MERGED","createdAt":"2026-09-01T00:00:00Z","url":"u","isCrossRepository":false}]')"
push refs/heads/feature
expect "judges by the newest PR regardless of list order" 0

stub_gh "$(prs "$MERGED")"
push refs/heads/main
expect "never checks main" 0

push refs/heads/feature "$ZERO"
expect "allows deleting a merged branch" 0

push refs/tags/v1
expect "ignores tags" 0

stub_gh 'echo "HTTP 502" >&2; exit 1'
push refs/heads/feature
expect "lets the push through when gh fails" 0

OUTPUT=$(echo "refs/heads/x ${SHA} refs/heads/feature ${ZERO}" | GH="${STUB_DIR}/missing-gh" bash "$CHECK" origin git@github.com:o/r.git 2>&1)
STATUS=$?
expect "lets the push through when gh is not installed" 0

if [ "$FAILURES" -gt 0 ]; then
  echo "${FAILURES} failure(s)"
  exit 1
fi
