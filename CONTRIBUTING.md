# Contributing

Open an issue before you start on a new feature or a change in behavior. A small fix can go straight to a pull request. Report vulnerabilities as described in [SECURITY.md](SECURITY.md), not in an issue.

## Reporting a bug

Include the command, its output, and your CLI, n8n and Node.js versions. Say how n8n runs: Docker, npm or something else. Remove your instance token and anything private from the output.

## Making a change

You need Node.js 26 and pnpm.

```sh
pnpm install
pnpm check
```

`pnpm check` runs what CI runs: lint, typecheck, tests, build, the format check, knip and the script tests.

- Keep each pull request to one concern, based on `main`.
- Add a test for a change in behavior. Tests run with the network blocked, against the fakes in `test/support/`.
- Use synthetic fixtures only. Never add a real package that carries a risk indicator, or working exploit code.
- Request and response schemas come from [`@nodesentry/agent-contracts`](https://github.com/nodesentry/contracts). Change them there.
- [AGENTS.md](AGENTS.md) has the code layout and conventions, for people and coding agents.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
