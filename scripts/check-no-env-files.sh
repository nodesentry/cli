#!/usr/bin/env bash
set -euo pipefail

list_paths() {
  if [ "${1:-}" = "--staged" ]; then
    git diff --cached --name-only --diff-filter=ACMR -z
  else
    git ls-files -z
  fi
}

paths=$(mktemp)
trap 'rm -f "$paths"' EXIT
list_paths "$@" > "$paths"

offenders=$(
  { grep -zE '(^|/)\.(env[^/]*|envrc)$' "$paths" || [ $? -eq 1 ]; } \
    | { grep -zvE '(^|/)\.env\.example$' || [ $? -eq 1 ]; } \
    | tr '\0' '\n'
)

if [ -n "$offenders" ]; then
  echo "::error::Env files must not be committed; only .env.example is allowed:" >&2
  printf '%s\n' "$offenders" | sed 's/^/  /' >&2
  exit 1
fi
