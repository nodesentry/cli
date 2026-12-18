# CI

Read this before you add or change a CI workflow, a required check or a script CI runs.

CI is GitHub Actions. `.github/workflows/ci.yml` holds the checks, and its `CI Gate` aggregator job is the only required check. `.github/workflows/security-scan.yml` runs Gitleaks, Semgrep and zizmor (see [`supply-chain.md`](supply-chain.md)).

## Speed and reliability

### Cancel superseded PR runs; never cancel runs on `main`

`Foundation`

**Why.** A new push makes the old PR run worthless. A run on `main` cancelled halfway leaves its result unknown.

**How.**

```yaml
concurrency:
  group: ci-${{ github.head_ref || github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

Any future deploy workflow uses `cancel-in-progress: false`.

**Reference implementation.** The top of `ci.yml` and `security-scan.yml`.

**Verify.** Two quick pushes to one PR leave the first run cancelled.

### Retry installs against registry blips

`Foundation`

**Why.** A single transient `ECONNRESET` from the registry fails a whole CI run.

**How.** Raise the package manager's fetch retries and timeouts: `fetch-retries=5`, `fetch-retry-mintimeout=20000`, `fetch-retry-maxtimeout=120000`, `fetch-timeout=120000`.

**Reference implementation.** The root `.npmrc`, which pnpm reads.
