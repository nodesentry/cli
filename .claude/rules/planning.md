# Planning

Read this before planning any non-trivial change: a new feature, a new app or package, a schema change, or anything touching more than a handful of files. It covers how to ground a plan in the code that exists and what a plan must contain.

## Ground the plan in the code

### Scout the area before writing a plan

`Foundation`

**Why.** Plans written from assumptions add a second helper next to the one that exists, pick a pattern the codebase moved away from, or put logic in the wrong layer. Each of those costs a review round or a rewrite.

**How.** For each file or module the change touches:

- Search for prior art on the specific concern: dates and time zones, storage keys, validation, HTTP clients, retries, formatting, config.
- Read the immediate neighbours of where the new code will live. The imports, helpers and call sites in that file show the established pattern.
- Read at least one downstream consumer of a function you add, and one upstream caller of a function you change.

**Verify.** Every recommendation in the plan points at a concrete `file:line`. A claim such as "X doesn't exist" or "this is how the codebase does it" without a citation is not allowed.

### Put logic in the module that owns the concept

See [`code-quality.md`](code-quality.md#put-logic-in-the-module-that-owns-the-concept).

## Decide

### Bring options to the user at a real fork; do not pick silently

`Foundation`

**Why.** An agent that resolves a genuine design fork on its own builds the wrong thing confidently, and the user finds out at review.

**How.** When the plan reaches a choice with real trade-offs (data model, ownership, a new dependency, an irreversible step), stop. Present the options with a recommendation and wait. A choice with an obvious conventional answer is not a fork: take the answer and mention it.

## What a plan contains

### Write plans in a fixed shape

`Foundation`

**Why.** A reviewer approves a plan faster when they know where to look for the scope, the risk and the reuse. A fixed shape also makes gaps visible.

**How.** Every plan has:

- **TL;DR**: three to five lines covering what changes, what does not, and the main risk.
- **High-level approach** before any technical detail.
- **Reuse table**: each need mapped to the existing file it reuses or clones, with paths.
- **A diagram** of the data flow for medium or larger changes, marking new parts and existing ones.
- **Out of scope**: what is deliberately deferred, one line each.
- **Test plan**: which paths get which kind of test (see [`testing.md`](testing.md)).
