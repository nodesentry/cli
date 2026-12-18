# Agent setup

Read this before writing or changing the repo's agent instructions, rule files, hooks or agent settings. It covers how to structure what an agent reads and what an agent may do on its own.

## Instructions

### Make the root agent file a router, not a manual

`Foundation`

**Why.** Everything in the root file is loaded on every task. A long root file costs context on every turn and buries the rule that matters under rules that do not apply. Agents follow a short file more reliably than a long one.

**How.**

- The root file (`AGENTS.md`, with a one-line `CLAUDE.md` pointing to it) holds only rules that apply to almost every task: git and PR conventions, the planning method, the repo layout, how to run checks.
- Everything else lives in one rule file per topic, under `.claude/rules/`.
- The root file lists each rule with a trigger: "Before opening a PR, read `.claude/rules/git-and-prs.md`."
- A trigger names the task, not the topic, so the agent can recognise the moment.

**Reference implementation.** `AGENTS.md` lists every file in `.claude/rules/` with its trigger.

### Keep personal preferences out of the repo, and repo facts out of personal files

`Foundation`

**Why.** Another person's agent should behave the same as yours on the same repo. Personal habits committed to the repo get imposed on everyone, and repo facts kept in one person's memory vanish for everyone else.

**How.**

- The repo's agent files hold what is true of the repo: conventions, gates, wiring.
- The user-level file holds the person's preferences: tone, tools, browser profile.
- An agent's own memory holds only what neither file records.

## Autonomy

### Write down what the agent does without asking, and what it never does

`Foundation`

**Why.** Without explicit boundaries an agent either asks permission for everything, which is slow, or acts on things that are the owner's call, which is unsafe and hard to undo when the action is outward-facing.

**How.** The root file says both:

- **Does without asking:** run checks, commit, push, and open a PR once local checks pass.
- **Never does unless the owner says so in that session:**
  - merge a PR or arm auto-merge;
  - `--no-verify`;
  - add a lint or type suppression;
  - request a reviewer;
  - post a PR comment other than a reply in a review-bot thread;
  - trigger a paid bot review;
  - force-push to a shared branch.

See [`git-and-prs.md`](git-and-prs.md) for the PR side.

### Set an escalation rule for debugging

`Foundation`

**Why.** An agent that keeps trying hypotheses burns time and stacks speculative changes on the code.

**How.** After three failed hypotheses, stop and report what was tried and what was ruled out. Fix the root cause with a regression test that fails without the fix. Pause for the owner when the fix grows past a handful of files.

**Reference implementation.** `AGENTS.md` states this rule.

## Hooks and settings

### Format every file right after the agent writes it

See [`linting-and-formatting.md`](linting-and-formatting.md#format-every-file-an-agent-writes-right-after-it-writes-it).

### Hooks nudge; they never block, and they set their own environment

`Foundation`

**Why.** A blocking hook that fails for an environmental reason, such as a missing binary or a non-login shell, stops every session. Hooks also run without the user's shell profile, so a hook that assumes `PATH` fails in confusing ways.

**How.**

- Every hook exits 0, or ends in `|| true`.
- Each hook reads the project directory from the variable the agent provides, not from the current directory.
- Hook scripts and settings are committed. A hook whose script is gitignored works on one machine only.

**Reference implementation.** The post-write hook in `.claude/settings.json` runs `pnpm exec prettier --write` on the written file.

**Verify.** Every hook command in `.claude/settings.json` ends in `|| true` or cannot exit non-zero.
