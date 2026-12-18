# Supply chain and security scanning

Read this before you add a dependency or a third-party action, or change how dependencies are pinned. It covers what you pull in, how it is pinned, and what scans every change.

## What you pull in

### Do not add a dependency for what a few lines or an installed one can do

`Foundation`

**Why.** Every dependency is code you run without reviewing it, and a package someone else can publish under your name.

**How.** Climb the simplicity ladder in [`code-quality.md`](code-quality.md#climb-the-simplicity-ladder-and-stop-at-the-first-rung-that-holds): the standard library first, then a dependency already installed, then a few lines of your own. Add a new package only when none of those holds.

### Pin the package manager and the runtime

`Foundation`

**Why.** A different pnpm version regenerates the lockfile differently. A different Node version changes native module ABIs. Either one turns "works on my machine" into a CI failure.

**How.**

- `"packageManager": "pnpm@<exact>"` in the root `package.json`.
- `.nvmrc` with the Node version.
- The two must agree with whatever CI installs.

**Reference implementation.** Node 26 in `.nvmrc` and `engines`; pnpm in `packageManager` (`pnpm@10.33.0`).

### Wait seven days before installing a newly published version

`Growth`

**Why.** Malicious releases of popular packages are usually found and pulled within days. A short quarantine means you almost never install one.

**How.**

- The package manager refuses to resolve any version published in the last 7 days.
- New dependencies are saved as exact versions, so the lockfile and the manifest name the same version.
- A dependency bot, if one is added, applies the same 7-day wait, except to security updates.

**Reference implementation.** `pnpm-workspace.yaml` sets `minimumReleaseAge` to 7 days (in minutes: `10080`), exact saves, `blockExoticSubdeps: true` and `trustPolicy: no-downgrade`. `.npmrc` sets `min-release-age=7` for any npm call.

**Verify.** `grep -n minimumReleaseAge pnpm-workspace.yaml` prints `10080`.

### Never commit env files

See [`config-and-secrets.md`](config-and-secrets.md#keep-env-files-out-of-git).

## Pinning and scanning CI

### Pin third-party actions to a full commit SHA

`Foundation`

**Why.** A tag can be moved to a different commit. In a 2025 supply-chain attack, existing tags of a popular action were rewritten to malicious code, and only workflows pinned by SHA were safe.

**How.** `uses: owner/action@<40-char-sha> # vX.Y.Z`, first-party `actions/*` included. Container images are pinned to an exact version. Tools installed in a `run:` step are pinned too.

**Reference implementation.** Third-party actions in `.github/workflows/` are pinned to full SHAs. zizmor in `.github/workflows/security-scan.yml` audits the workflow files.

**Verify.** `grep -rnE 'uses: [^.][^@]*@v?[0-9]' .github/workflows` prints nothing, and Semgrep's mutable-action-tag rule passes.

### Scan for secrets with an allowlist pinned to the exact finding

`Foundation`

**Why.** Committed secrets stay in history forever. An allowlist entry that matches a whole file or rule also hides the next real leak in that file.

**How.**

- Run a secret scanner on the full history of every PR. Allowlist entries are `<commit>:<path>:<rule>:<line>`, so one entry covers one finding and nothing after it. Rotate a leaked secret before allowlisting the finding.
- Run the same scanner in pre-push over the commits the push adds, so a finding shows up before CI. Hex strings, test webhook secrets and credential patterns in detector code all trip the generic rules.
- For a test value, a public value or a detection pattern, append the printed `Fingerprint` line to the allowlist and commit it in the same push. A rebase or amend changes the commit SHA, so its entries must be added again.

**Reference implementation.** Gitleaks in `.github/workflows/security-scan.yml`, and `scripts/check-secrets-in-push.sh` through husky `pre-push`. The hook skips with a warning when `gitleaks` is not installed (`brew install gitleaks`). Allowlist entries go in `.gitleaksignore`.
