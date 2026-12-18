# Linting and Formatting

Read this before changing lint, format, type-check, dead-code or git-hook config, or adding a lint rule.

## Formatting

### Let the formatter decide style, including import order

`Foundation`

**Why.** Style debates in review cost round trips and decide nothing. Diffs that only reorder imports hide the real change.

**How.** One formatter config at the root, run on every file type it supports. Import order is part of it, so no one sorts imports by hand. Reviewers never comment on formatting (see [`code-review.md`](code-review.md)).

**Reference implementation.** Prettier with `@trivago/prettier-plugin-sort-imports`.

**Verify.** `pnpm exec prettier --check .` passes on a clean checkout.

### Keep the formatter away from files whose bytes carry meaning

`Foundation`

**Why.** A formatter reflows what it does not understand. It collapses a prompt template's headings and bullets into one paragraph, and turns a regenerated file into a spurious diff.

**How.** Add to the ignore file: prompt templates, generated code, and fixtures that must stay byte for byte. Every entry gets a one-line reason in the ignore file, so no one deletes it as clutter.

**Reference implementation.** `.prettierignore`, each entry with a reason.

### Format every file an agent writes, right after it writes it

`Foundation`

**Why.** An agent's edits arrive unformatted, and a format-only diff on the next commit hides what changed.

**How.** A post-edit hook runs the formatter on the edited file. The hook never fails the edit: a formatter error is not a reason to lose the change.

**Reference implementation.** The post-write hook in `.claude/settings.json` runs `pnpm exec prettier --write` on the written file. See [`agent-setup.md`](agent-setup.md#hooks-nudge-they-never-block-and-they-set-their-own-environment).

## Lint rules

### Ban one-off patterns with a selector whose message names the fix

`Foundation`

**Why.** Many bans do not need a full rule. A selector is a line of config, and a message that names the replacement saves the reader a search.

**How.** Use `no-restricted-syntax` or `no-restricted-imports` with a message that says what to use instead: "Import from src/ through the '~/' alias instead of a '../' parent path."

**Reference implementation.** `eslint.config.mjs` (flat config, typescript-eslint) bans `../` imports and extensions in imports, and holds the `noDoubleCasts` block.

**Verify.** Each ban's message names the replacement.

## Strict rules

### Turn a rule on for the whole repo; add a ratchet only when it has a backlog

`Foundation`

**Why.** This repo started with no legacy code, so every rule can hold everywhere. A ratchet that lints only added lines is for a rule that arrives with a backlog.

**How.** Custom rules live in `eslint-rules/` and are on in `eslint.config.mjs`: `no-verbose-comments`, `no-double-casts`, and a `complexity` limit of 20 outside tests. If a new rule would fail on existing code, either fix the code in the same PR or add a new-code ratchet like the monorepo's `scripts/lint-new-code.ts`.

**Verify.** `pnpm lint` passes.

## Dead code

### Fail CI on unused files, exports, types and dependencies

`Growth`

**Why.** Dead code and phantom dependencies pile up, and agents copy the patterns they find, dead ones included.

**How.** Turn on every issue type: unused files, dependencies, dev dependencies, exports, types, unlisted dependencies, unresolved imports and unused binaries. List each workspace's entry and project globs. Count test files as entry points, so test-only helpers are not reported. Ignore generated code explicitly. Tools resolved implicitly (such as `tsx`) go in an ignore list.

**Reference implementation.** knip (`knip.json`), run in `.github/workflows/ci.yml`.

**Verify.** `pnpm exec knip` passes.

## Types

### Type-check as its own task, reporting every failing package in one run

`Foundation`

**Why.** A type error that only shows up in the build hides behind the first failing package, so a fix-and-retry loop finds one at a time.

**How.** A `typecheck` task separate from `build`, using `--noEmit`, run with the task runner's continue-on-error flag.

**Reference implementation.** `pnpm typecheck` (`tsc`, no emit).

## Git hooks

### Run fast, staged-only checks in pre-commit, in a fixed order

`Foundation`

**Why.** A hook that checks the whole repo is slow enough that people bypass it. Checking only what is staged keeps it under a few seconds.

**How.** In order:

1. Block staged env files (`.env*`, `.envrc`) other than `.env.example`. `git add -f` bypasses `.gitignore`, and secret scanners miss env files whose values do not look like secrets. Read paths NUL-delimited, so odd filenames cannot slip past.
2. Type-check the project when a TypeScript file is staged.
3. Lint with autofix and format.

**Reference implementation.** husky `pre-commit`: `scripts/check-no-env-files.sh --staged`, then `pnpm typecheck`, then lint-staged.

### Refuse to push to a branch whose PR already merged

See [`git-and-prs.md`](git-and-prs.md#never-push-to-a-branch-whose-pr-already-merged).

### Run the same checks in CI over every tracked file

`Foundation`

**Why.** Hooks are skipped with `--no-verify` and never see lines that arrive through a merge.

**How.** Every pre-commit check also runs in CI: the env-file check over all tracked files, type-check, lint and format.

**Reference implementation.** `.github/workflows/ci.yml`, behind the `CI Gate` job. Each pre-commit check above has a matching CI step.
