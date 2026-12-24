# NodeSentry CLI

The public client for [NodeSentry](https://nodesentry.io). Commands are grouped by platform: `nodesentry <platform> <command>`. n8n is the only platform so far, and each platform's code lives in its own folder under `src/`. `nodesentry n8n agent` runs next to a self-hosted n8n: it fetches the instance's policy from the NodeSentry API, applies it as n8n's community-package allowlist, and reports back what n8n loaded. Request and response schemas come from the published `@nodesentry/agent-contracts` package. Never copy them into this repo.

## Always

- Use `pnpm`. Commands are the scripts in `package.json`. Read it rather than guessing a name.
- Before claiming code does or does not exist, search for it. Recommendations cite `file:line`.
- Never add code comments except tool directives and the rare note that prevents a real mistake.
- Never add lint or type suppressions (`eslint-disable`, `@ts-expect-error`) without asking first.
- Never use empty catch blocks.
- After three failed hypotheses while debugging, stop and report what was tried and ruled out.

## Hard rules

- Never execute downloaded package code: no `npm install` of community packages, no `require()` or `import()` of them, no lifecycle scripts. Only n8n installs packages, on the customer's machine.
- Never touch a third-party n8n instance. Test against fakes, or the offline P2 lab in the private monorepo.
- The instance token never appears in logs, output, errors, test snapshots or commits.
- Say "risk indicator", never "malicious".
- Tests use synthetic fixtures only.
- Never put the owner's name or company name into external services.

## Git and PRs

- Branch names are short descriptive kebab-case, with no ticket ID and no `feat/`-style prefix. PR titles are plain imperative sentences.
- One concern per PR, always based on `main`, never stacked.
- Before opening a PR, run `/simplify` on the branch and apply its fixes.
- Once a change is finished and `pnpm check` passes, commit, push and open the PR without asking.
- Never merge, arm auto-merge, use `--no-verify`, request reviewers, post PR comments or trigger a bot review unless told to in this session.
- Never create an npm package or trusted publisher, and never push a `v*` tag, without the owner's go-ahead in that session.

## Releasing

A `v*` tag runs `.github/workflows/publish.yml` in the GitHub environment `npm`, which only `v*` tags may deploy to. It checks that the tag matches `package.json`, runs the checks and the build, and publishes `@nodesentry/cli` to npm through trusted publishing (OIDC, no stored token) with provenance. A second job then creates the GitHub release for the tag, with `nodesentry.mjs` and `nodesentry.mjs.sha256` attached. The README's Docker steps download both from the latest release. To release: a PR bumps `version`, then, with the owner's go-ahead, push the tag `v<version>` on the merged commit.

## Before you…

| Before you…                                      | Read                                      |
| ------------------------------------------------ | ----------------------------------------- |
| plan a non-trivial change                        | `.claude/rules/planning.md`               |
| write or change application code                 | `.claude/rules/code-quality.md`           |
| review a diff                                    | `.claude/rules/code-review.md`            |
| touch lint, format, dead-code or git-hook config | `.claude/rules/linting-and-formatting.md` |
| branch, commit or open a PR                      | `.claude/rules/git-and-prs.md`            |
| change a CI workflow                             | `.claude/rules/ci.md`                     |
| add a dependency or a third-party action         | `.claude/rules/supply-chain.md`           |
| write or review a test                           | `.claude/rules/testing.md`                |
| add or change config, env vars or secrets        | `.claude/rules/config-and-secrets.md`     |
| change agent instructions, hooks or settings     | `.claude/rules/agent-setup.md`            |
| write a PR body, plan, doc or README             | `.claude/rules/writing.md`                |

## Layout

| Path                                           | What                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/bin.ts`                                   | The `nodesentry` executable                                                                                          |
| `src/cli.ts`                                   | Top-level dispatch by platform                                                                                       |
| `src/config.ts`                                | The only reader of the environment: instance settings shared by every platform, plus each platform's own             |
| `src/api.ts`, `src/registry.ts`, `src/pins.ts` | Shared by every platform: the NodeSentry API client, the npm registry check, pin rules                               |
| `src/n8n/`                                     | n8n: its commands, the agent loop, starting n8n, reading what it installed, `n8n audit`                              |
| `test/`                                        | Entry-point tests. `test/support/` holds the network guard and the fakes; `test/fixtures/fake-n8n.mjs` is a fake n8n |
| `eslint-rules/`                                | Custom lint rules: `no-verbose-comments`, `no-double-casts`                                                          |
| `scripts/`                                     | Git-hook and CI scripts                                                                                              |

A new platform gets its own folder under `src/` and its own `nodesentry <platform>` commands. Do not add an abstraction over platforms until a second one exists.

## Local development

- `pnpm install`, then `pnpm check` runs lint, typecheck, tests, build, the format check, knip and the script tests.
- `pnpm build` writes one self-contained file, `dist/nodesentry.mjs`, with every dependency bundled.
