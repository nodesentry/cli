#!/usr/bin/env bash
set -uo pipefail

GITLEAKS="${GITLEAKS:-gitleaks}"
BASE_REF="${SECRETS_BASE_REF:-origin/main}"
ZERO_SHA_PATTERN='^0+$'
BLOCKED=0

if ! command -v "$GITLEAKS" > /dev/null 2>&1; then
  echo "pre-push: gitleaks is not installed, so this push was not scanned for secrets. Install it with 'brew install gitleaks' to catch findings before CI does." >&2
  cat > /dev/null
  exit 0
fi

if ! git rev-parse --verify --quiet "${BASE_REF}^{commit}" > /dev/null; then
  echo "pre-push: ${BASE_REF} not found, so this push was not scanned for secrets" >&2
  cat > /dev/null
  exit 0
fi

while read -r _local_ref local_sha remote_ref _remote_sha; do
  [[ "$local_sha" =~ $ZERO_SHA_PATTERN ]] && continue
  [[ "$remote_ref" == refs/heads/* ]] || continue
  [[ "${remote_ref#refs/heads/}" == main ]] && continue

  if ! "$GITLEAKS" git --no-banner --redact --verbose --log-level warn \
    --log-opts="${BASE_REF}..${local_sha}" . >&2; then
    BLOCKED=1
  fi
done

if [ "$BLOCKED" -eq 1 ]; then
  cat >&2 << 'EOF'

pre-push: gitleaks found secrets in commits this push adds. CI's Security Scan job will fail the same way.
- A real secret: rotate it, then remove it from the branch's history.
- A test value, a public value or a detection pattern: append each Fingerprint line above to .gitleaksignore, commit, and push again.
  A rebase or amend changes commit SHAs, so fingerprints for rewritten commits must be added again.

EOF
fi

exit "$BLOCKED"
