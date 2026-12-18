# Code Quality

Read this before writing or changing application code. It covers what code must be. What is worth saying about someone else's code is in [`code-review.md`](code-review.md).

## Deciding what to write

### Climb the simplicity ladder and stop at the first rung that holds

`Foundation`

**Why.** Most bugs live in code that did not need to exist. Every abstraction, option and helper is something the next reader has to understand and the next refactor has to preserve.

**How.** Before adding code, ask in order:

1. Does this need to exist? If the need is speculative, skip it and say so.
2. Does the standard library do it? Use it.
3. Does an installed dependency do it? Use it. Never add a dependency for what a few lines or an existing one already does.
4. Can it be a readable one-liner? Write the one line.
5. Only then write the minimum code that works, simple enough to read cold.

Deletion beats addition: no abstraction with a single caller, no config for a value that never changes, no scaffolding "for later".

**Verify.** A reviewer can name the rung each new function stopped at. Code that skipped a lower rung without a reason is a review finding.

### Search for an existing helper before writing one

`Foundation`

**Why.** A second utility that overlaps an existing one is duplication that arrives looking like reuse. The two drift, and callers pick one at random.

**How.** Grep for the concept (date handling, retries, formatting, validation, HTTP clients, storage keys) before writing a helper. If something nearly fits, extend it instead of adding a sibling. Put a new shared piece next to the related shared pieces.

**Verify.** The PR names the existing helpers it considered, or says none exist and where it looked.

### Extract on the third occurrence, or on the second when drift would break behavior

`Foundation`

**Why.** Abstracting too early couples code that only looked alike. Abstracting too late leaves copies that must change together with nothing tying them.

**How.**

- One occurrence: write it inline.
- Two: usually still inline. Extract only when the copies must stay in sync to stay correct, such as a storage key written in one place and read in another.
- Three or more: extract. The rule of three applies within a single PR: three copies introduced by one diff is the trigger, not a follow-up.

### Put logic in the module that owns the concept

`Foundation`

**Why.** Feature rules enforced in a generic layer (a request handler, a shared utility) leak: the next caller of the feature skips them, and the generic layer accumulates special cases.

**How.** Gate feature behavior inside the module that owns the feature. If a caller enforces an invariant the callee already enforces, delete the caller's copy. If a function's name covers one thing and its body does three, split it.

## Types

### Never use `any`; use `unknown` and narrow

`Foundation`

**Why.** `any` turns off the compiler for everything it touches, so a changed shape surfaces at runtime instead of at build time.

**How.** Use the specific type. When the type is truly unknown (parsed JSON, a caught error, a third-party payload), use `unknown` and narrow with a type guard or a zod schema.

**Reference implementation.** `@typescript-eslint/no-explicit-any` set to `error` in `eslint.config.mjs`, including tests.

**Verify.** `grep -n "no-explicit-any" eslint.config.mjs` shows no `off` override.

### Never cast through `unknown` or to `never`

`Foundation`

**Why.** `as unknown as T` and `as never` silence the compiler instead of fixing the type. When an API response changes shape, the cast hides it until production.

**How.** Fix the declared type, or parse the data with a schema. Tests may cast to build partial fixtures.

**Reference implementation.** The `noDoubleCasts` block in `eslint.config.mjs`, and the `no-double-casts` rule in `eslint-rules/`.

### Never suppress a lint or type error without asking the owner first

`Foundation`

**Why.** A suppression hides the finding from every later reader and every later run of the check.

**How.** Fix the code. If a suppression (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`) still looks necessary, ask the owner before adding it, and say why.

**Verify.** `git grep -nE "eslint-disable|@ts-ignore|@ts-expect-error"` shows only suppressions the owner approved.

### Start every workspace from one strict compiler config

`Foundation`

**Why.** Per-package compiler settings drift, and the loosest package sets the real standard for the repo.

**How.** One base config that every workspace extends. The settings that matter:

- `strict: true`
- `noUncheckedIndexedAccess: true`: an index lookup can be `undefined`, and the type says so
- `isolatedModules: true` and `moduleDetection: "force"`
- `module`: `ESNext`, and `moduleResolution`: `Bundler`, so imports carry no file extension (see below)
- `target`: a current ES version

**Reference implementation.** TypeScript 6.0, in the root `tsconfig.json`.

### Write imports without file extensions, and run TypeScript through a resolver that allows it

`Foundation`

**Why.** Under `NodeNext`, every relative import must spell the emitted file (`./store.js`), and Node's own type stripping needs `./store.ts`. Either way the extension is noise that every import repeats and every rename has to fix.

**How.**

- Write `import { writeParquet } from './store'`.
- Never run the compiler's output directly on Node. Run Node apps, scripts and CLIs through a runner that resolves extensionless paths.
- `tsc` only type-checks (`noEmit: true`).
- Ban extensions in relative imports with `no-restricted-imports`, so one never comes back.

**Reference implementation.** Node apps run through `tsx`. `eslint.config.mjs` bans extensions in imports.

**Verify.** `pnpm typecheck` passes, and `git grep -nE "from '\\.{1,2}/[^']*\\.[jt]s'"` finds nothing.

### Import through one alias for the source root, never with `../` parent paths

`Foundation`

**Why.** A `../../core/net` import breaks when either file moves, and the same module reads differently from every folder that imports it. An alias for each workspace's `src/` keeps each import valid after a move and spells every dependency the same way everywhere.

**How.**

- Write `import { fetchWithRetry } from '~/core/net'`. Same-folder imports stay `./x`. Another workspace is imported by its package name, never by path.
- Put every import at the top of the file. No imports inside functions.
- Set `paths` in each workspace's own tsconfig, not in the shared base: with no `baseUrl`, `paths` resolves from the file that declares it.
- Point the type-aware linter, knip and the import sorter at the same tsconfig, so all of them resolve the alias.

**Reference implementation.** Each workspace tsconfig maps `"~/*": ["./src/*"]`. `tsx` honours it at run time. `eslint.config.mjs` bans `../` imports.

**Verify.** `git grep -nE "from '\\.\\./"` finds nothing, and `pnpm typecheck` and the linter pass.

### Model state as a discriminated union

`Foundation`

**Why.** A bag of optional fields (`isLoading`, `error?`, `data?`) allows combinations that can never happen, and every reader has to guess which ones are real.

**How.** One `status` field per state, each variant carrying only the fields that exist in that state. Switch on `status`, and let the compiler check that every variant is handled.

## Errors

### Never swallow an error

`Foundation`

**Why.** An empty catch, or a bare `return null` on failure, turns a crash you would have seen into wrong data you will not.

**How.** Every caught error is rethrown, converted to a typed error, or logged with context. Never write an empty catch block. If you want to swallow an error entirely, the design is usually wrong: reconsider where the error should be handled.

**Reference implementation.** ESLint `no-empty` with `allowEmptyCatch: false` in `eslint.config.mjs`.

## Comments

### A comment states a constraint, in at most two lines

`Foundation`

**Why.** Narrative comments go stale and no one updates them. A long comment usually means the code needs a better name, an extraction or a test.

**How.**

- Write no comments. Code explains itself through names and structure.
- Two exceptions: a directive the tooling requires, and a rare critical constraint a reader could not infer, such as "the vendor ignores the idempotency key, so a retry creates a duplicate".
- Never add section dividers or labels.
- Delete docs that restate what the types or the schema already say.

**Reference implementation.** The `no-verbose-comments` rule in `eslint-rules/`, on in `eslint.config.mjs`.

### Keep point-in-time context out of code

`Foundation`

**Why.** Dates, incident stories, "verified with the vendor" and quoted error strings describe a moment. Code outlives the moment, and the comment becomes a lie.

**How.** Put the story in the PR body. The one exception is a forward-looking deletion trigger on deliberately temporary code: "delete once the old clients are gone".
