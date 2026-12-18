# Code Review

Read this before reviewing a diff, your own or someone else's. It says what a review comment has to be worth. What the code itself must be is in [`code-quality.md`](code-quality.md).

## What to look for

### Spend comments in priority order and stop when the important ones are answered

`Foundation`

**Why.** A review's value is what it catches divided by what the author has to read. Twenty nits bury the one correctness bug.

**How.** Work this list top-down:

1. Correctness that has no workaround.
2. A fix that treats the symptom while the cause stays live.
3. The same logic landing in a second place instead of one shared place.
4. Code that did not need to exist.
5. Everything else.

Anything from rung 5 is a nit: say it once, label it take-or-leave, and never let it hold up a correct fix for a live bug. Never comment on formatting, import order, or naming a reader can follow; Prettier and ESLint own those. Never restate what the diff already shows.

### Verify claims before forming an opinion

`Foundation`

**Why.** Reviewing from the diff alone produces confident guesses. Root-cause claims in PR descriptions are often wrong even when the fix works.

**How.** Check out the branch, run the tests for the changed area and record the result with the commit SHA. Re-derive any claimed root cause independently. Prove a claimed behavior change: freeze the clock, inject the input, print before and after. Check whether another open PR collides with this one; a merge-order conflict is a finding.

**Verify.** Every finding has a `file:line` and either a reproduction or test output. A finding with neither is a guess: verify it or drop it.

### Fix the cause, not the symptom

`Foundation`

**Why.** A change that makes a failure stop reproducing is not the same as a change that makes it impossible. The cause, still reachable by another path, comes back.

**How.** Re-derive the cause from the diff, not from the description. Say so when the fix leaves the cause reachable. The common shape is a defensive layer stacked on an unfixed cause: a null check where the null should never have been produced, a retry around a call that is not idempotent, a fallback that hides bad state instead of rejecting it.

### Check every sibling variant a new branch should cover

`Foundation`

**Why.** Domain concepts usually come in parallel variants: several package ecosystems, several finding kinds, several environments. A new conditional routinely handles the variant the author was looking at and silently does nothing for the sibling. A silent no-op is worse than an error: the feature reports success and gives that segment a wrong answer.

**How.** For any new branch on a variant-carrying field, find the sibling values and say what happens on the path that misses. Same check for a `switch` or a map keyed by an enum with more members than the diff handles.

### Assume every boundary call succeeds and its response is lost

`Foundation`

**Why.** Wherever a write leaves the database (an external API, a queue consumer, a scheduled run, anything retried or timed out), a lost response triggers a retry. If identity comes from a timestamp or a random value, the retry creates a duplicate.

**How.** Ask what the retry creates. Derive identity deterministically from the entity being acted on, pass it as the idempotency key, and treat "already exists" as success.

### Enumerate duplication, then name the one helper

`Foundation`

**Why.** "This is duplicated" is not actionable. The count is the argument, and the list is what shows the author the copy they were about to miss.

**How.** List every site by `file:line`, marking which existed and which the diff adds. Name the single function that collapses them and where it lives. Before accepting any new helper, search for an existing one.

### Make defaults fail safe toward production

`Foundation`

**Why.** When config is missing, the branch the code takes decides whether a typo breaks production.

**How.** Treat "if not `local`, then production" as the default shape, and an explicit allowlist of non-production values as the exception. Local-only affordances (auth bypasses, debug branches, seeded fixtures) must be unreachable in `prod`. Env values are spelled exactly `local`, `dev` or `prod` (see [`config-and-secrets.md`](config-and-secrets.md)).

### Check that each test still asserts what its name claims

`Foundation`

**Why.** After a refactor, test names drift off the behavior and the test keeps passing while guarding nothing. A test that derives its expected value the same way the code does asserts nothing.

**How.** When a diff changes behavior a test names, check the assertions still turn on that behavior. Flag the rename and the missing assertion together.

### Delete comments and docs that will not age

`Foundation`

**Why.** Point-in-time context in code goes stale. Docs that restate types or schemas drift from them.

**How.** Move narrative to the PR body (see [`code-quality.md`](code-quality.md#keep-point-in-time-context-out-of-code)). Flag any new comment that is not a tooling directive or a critical constraint.

## Writing the review

### Make every finding cheap to act on

`Foundation`

**Why.** A finding the author has to decode costs a round trip, and each round trip costs a wait.

**How.**

- Every finding carries `file:line` and the concrete replacement, as a suggestion block when it is a line or two.
- Questions beat directives when the author may know something you do not: "why does the client need us to compute this?"
- State uncertainty out loud. A hunch you cannot cash out is worth one sentence and does not block.
- Open with one specific line on what is right, not "LGTM".

### Bucket findings, and approve to unblock

`Foundation`

**Why.** A review that blocks on everything trains authors to wait for reviewers instead of shipping. A review that blocks on nothing lets real bugs merge.

**How.** Three buckets, labeled:

1. **Fix before merge.** Real bugs, and an affordable redesign.
2. **Fine to defer, with a written follow-up.** Record the follow-up in the PR body, so it is not lost.
3. **Nits, take or leave.**

Approve with conditions by default. Block only what must never merge: a security hole, something that would break production (outage, data loss, an irreversible migration), or a required check that fails when you run it. When you block, say exactly what unblocks it. Add a short "things I checked so you don't have to" list.
