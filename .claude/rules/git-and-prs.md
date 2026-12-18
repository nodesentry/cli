# Git and pull requests

Read this before you create a branch, commit, push, open a pull request, or act on one. It covers how work gets from a branch to `main`: naming, size, the local gate, and what an agent may and may not do on a PR by itself.

## Branches

### Name branches in short descriptive kebab-case, and title PRs as plain imperative sentences

`Foundation`

**Why.** There is no ticket tracker, so the branch name and the PR title are the only labels a change carries. A name that says what the change does is readable in `git log`, in the PR list and in CI.

**How.**

- Branch name: short, descriptive, kebab-case, such as `block-network-in-tests`.
- No ticket ID. No type prefix such as `feat/` or `fix/`.
- PR title: a plain imperative sentence, such as "Block outbound network in tests". No prefix.

**Reference implementation.** Plan: an agent session-start hook that warns, and never blocks, when the branch name is not kebab-case or has a `/` prefix.

**Verify.** `git branch --show-current` matches `^[a-z0-9]+(-[a-z0-9]+)*$`.

### Never push to a branch whose PR already merged

`Foundation`

**Why.** When a PR merges, its branch is deleted. A later push recreates the branch, the commits sit on it, and they never reach `main`. Nothing signals that this happened.

**How.** A pre-push hook looks up the PR for the branch being pushed. If the PR merged and no open PR exists for the branch, the hook refuses the push and prints how to cherry-pick the commits onto a fresh branch from `main`. It skips `main` and branch deletions. It fails open: when the CLI is missing or the lookup errors, it warns and allows the push.

After a PR merges, start the next change on a new branch from `origin/main`. Never reuse the old branch.

**Reference implementation.** `scripts/check-push-to-merged-branch.sh`, wired through husky `pre-push`.

**Verify.** Push a commit to a branch whose PR merged. The push is refused.

## Shape of a PR

### Keep each PR to one concern

`Foundation`

**Why.** Small PRs get approved on the first pass. Mid-sized ones come back with findings, and each round trip buys another wait.

**How.**

- If the title needs "and" to say what the PR does, split it.
- Split before opening. Splitting a PR that has already been reviewed wastes that review.
- Refactors, formatting sweeps and behaviour changes go in separate PRs. A behaviour change buried in a reformat is invisible to the reviewer.
- Never ship code that nothing can reach. A feature with no entry point costs a full review and then gets cut.

### Base every PR on `main`; never stack PRs on another PR's branch

`Foundation`

**Why.** A PR based on a feature branch merges into that branch, not `main`. If the parent branch is later force-pushed, the merged work disappears with no signal.

**How.** Branch from `origin/main`. If two changes cannot be reviewed apart, put them in one PR.

### Do not rebase a PR just to bring it up to date

`Foundation`

**Why.** A rebase invalidates CI results and the reviewer's context, and buys nothing when the branch has no conflict.

**How.** Rebase or merge `main` in only to resolve a real conflict, or when you need a commit that landed on `main`.

**Verify.** Branch protection on `main` has "require branches to be up to date" turned off.

### Make the PR cheap to verify

`Foundation`

**Why.** A PR body that says what was verified lets the reviewer spend their time on judgement instead of reconstructing what the author did.

**How.** The PR body states:

- the exact commit you verified;
- which test suites ran, and which you could **not** run, said plainly;
- for a bug fix, evidence that the new test fails without the fix;
- what you deliberately did not do, and why.

### Run a simplify pass on the branch before opening its PR

`Foundation`

**Why.** The agent that wrote a change rarely steps back to look at its shape. Duplicated helpers, needless layers and wasteful loops then cost a review round, or merge and stay.

**How.**

- Once the change is finished, run the simplify pass over the branch's diff: reuse of existing helpers, simpler structure, efficiency, and code written at the wrong level of abstraction.
- It is a quality pass only. It does not hunt for bugs; that is code review's job ([`code-review.md`](code-review.md)).
- Apply what it finds in the same branch. When you decline a finding, say why in the PR body.
- Run it before the local gate below, so the gate checks the simplified code.
- Once per PR is enough. A trivial diff, a few lines of code or docs only, can skip it.

**Reference implementation.** Claude Code's built-in `/simplify` skill. Do not add a project skill named `simplify`.

### Run the full local gate before pushing

`Foundation`

**Why.** Tests passing is not the gate. A CI failure on a PR that is already waiting for review costs a whole round trip.

**How.** Before pushing, run what CI runs for the change: typecheck, lint, the formatter check, knip, the tests and the build. The pre-commit hook covers each commit's staged files only.

**Reference implementation.**

```sh
git fetch origin main --quiet
pnpm check
```

## What an agent does on a PR by itself

### Commit, push and open the PR once local checks pass, without asking

`Foundation`

**Why.** Stopping to ask "should I open the PR?" costs the owner a round trip for a question with one answer.

**How.** When a change is done and the local gate passes: commit, push, open the PR. Never use `--no-verify` without asking the owner first. If a hook fails, fix the cause.

### Never merge, request reviewers, or post unprompted PR comments

`Foundation`

**Why.** Each of these spends someone else's attention or makes a decision that belongs to the owner.

**How.**

- Never merge, and never arm auto-merge, without the owner's explicit consent in that session. Green checks are not consent.
- Never request a review from anyone. Do not offer it as a next step either. Report the PR's state and stop.
- Never post PR comments on your own: no summaries, status updates or "what changed" notes. The only allowed comments are replies in a review-bot thread, or a comment the owner explicitly asked for.
- Never trigger a paid bot review.
