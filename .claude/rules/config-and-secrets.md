# Config and secrets

Read this before adding or changing a config value, an environment variable, a secret, or the local development setup. It covers how environments are named, where values live, and how an app reads them.

The CLI runs on the customer's machine and reads only environment variables. It has no deploy target of its own.

## Naming and storage

### Use one canonical name for each environment, everywhere

`Foundation`

**Why.** If one system calls an environment `development`, another `dev` and a third `production`, every script needs a mapping table. Sooner or later one mapping is wrong, and a check passes against the wrong environment.

**How.** Use exactly `local`, `dev` and `prod`. Use the same strings in config values, file names, GitHub Environments, tags and log fields.

**Verify.** `git grep -nwE "development|production|staging"` finds no environment names outside prose.

### Keep env files out of git

`Foundation`

**Why.** `git add -f` bypasses `.gitignore`. Secret scanners match on content, so an env file whose values don't look like secrets passes them.

**How.**

- Commit only `.env.example`. It documents every key a developer needs.
- A script rejects any tracked `.env*` or `.envrc` file except `.env.example`. It reads paths NUL-delimited, so odd file names cannot slip past.
- It runs on staged files in the pre-commit hook, and on all tracked files in CI.

**Reference implementation.** `scripts/check-no-env-files.sh --staged` in husky `pre-commit`.

**Verify.** `git ls-files | grep -E '(^|/)(\.env|\.dev\.vars)'` prints only `.env.example` files.

## Reading config at runtime

### Validate config at startup and fail fast

`Foundation`

**Why.** An app that boots with a missing value fails later, on the first request that needs it, with an error far from the cause.

**How.**

- Define one schema per app, with required keys marked.
- Validate it at startup.
- Exit with a message that names every bad key.

**Reference implementation.** Each app's `src/config.ts` parses the environment with zod at startup.

### Read env vars only in the config module

`Foundation`

**Why.** Raw env reads scattered through the code skip validation and make tests depend on global state.

**How.** Only `src/config.ts` reads the environment. Everything else imports the parsed, typed values from it, or receives them as arguments.

**Verify.** `git grep -n "process.env" -- src` finds hits only in `src/config.ts`.
