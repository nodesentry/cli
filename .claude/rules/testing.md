# Testing

Read this before writing or reviewing a test. It covers which test to write, how to fake the outside world, and what test data is allowed.

A test exists to fail when behavior breaks and to pass when only the implementation changed. A test that mocks your own code does the opposite: it passes when the real wiring is broken and fails on every refactor.

Tests run on Vitest, in Node.

## Test data

### Use synthetic fixtures only; never real malware or working exploit code

`Foundation`

**Why.** NodeSentry deals with risky packages. A real sample or a working exploit in the repo is a live hazard on every machine and CI runner that checks it out, and it trips other scanners.

**How.** Build fixtures that carry only the pattern a rule detects, with inert payloads. Never copy a real malicious package, and never commit code that would work as an exploit.

**Verify.** A reviewer can read every fixture and see that running it does nothing harmful.

## Which test to write

### Write only two kinds of test: entry-point tests and pure unit tests

`Foundation`

**Why.** Tests in between, which build part of the app by hand and fake the rest, prove only that the fakes agree with each other. They stay green while production wiring breaks.

**How.** Pick by what the code is:

| The code is                                                            | Write                                                                                  |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| reached through an endpoint, a CLI command, a scheduled run or a queue | an entry-point test that drives it from outside                                        |
| a pure function: input in, value out, no database, no injected service | a unit test next to it                                                                 |
| anything else                                                          | an entry-point test. If no entry point can reach the code, the code is dead: delete it |

**Verify.** For any new test, ask which row it belongs to. A test that fits neither is the wrong kind.

### Use no test doubles in unit tests

`Foundation`

**Why.** A unit test that needs a mock, a spy or a cast to pass something off as a real type is testing code that is not pure. The double hides that.

**How.**

- No `vi.fn`, `vi.spyOn` or `vi.mock`, no `as unknown as` casts, no database client, real or fake.
- If you need one of these, either test through the entry point or pull the pure part out and unit-test that.
- Fake timers are fine.

**Verify.** Grep unit test files for `vi.fn`, `vi.spyOn` and `vi.mock`. Every hit is a test to move or a function to split.

### Make a bug fix's regression test fail without the fix

`Foundation`

**Why.** A test written after the fix that also passes before it proves nothing about the bug.

**How.** Write the test, run it against the unfixed code and see it fail for the reason the bug describes. Then apply the fix and see it pass. Say in the PR body that you did this.

### Keep test names and assertions in step

`Foundation`

**Why.** After a refactor a test's name drifts away from what it asserts. It keeps passing and guards nothing.

**How.**

- When a change alters behavior a test names, check the assertions still turn on that behavior.
- A test that computes its expected value the same way the code does asserts nothing. Use a literal expected value.
- Never write a test whose only assertion is a status code, or that a fake was called with the value the test just passed in.

## Entry-point tests

### Assert what the outside world sees, never internal calls

`Foundation`

**Why.** Asserting that one of your own functions was called couples the test to the implementation.

**How.** Assert three things only: the response or output, the files the command wrote, and what was sent to vendors (read from the vendor fakes).

## Faking the outside world

### Fake vendors, never your own code

`Foundation`

**Why.** Overriding your own module that wraps a vendor skips the wrapper, so retry, mapping and error handling never run in a test.

**How.**

- Fake each vendor at the lowest seam: the `fetch` call or the SDK method that sends the request.
- Keep all fakes in one place. Each records what was sent and lets a test set the response.
- When a test reaches a new vendor, add its fake there.

**Reference implementation.** The fakes live in `test/support/`.

### Block all outbound network in tests and fail the test if anything tried

`Foundation`

**Why.** An unfaked vendor call either leaks to the real vendor or fails in a way that looks like a bug in your code.

**How.**

- At startup, wrap the runtime's network primitives so any call not to a local test service throws.
- Record each blocked attempt, and fail the test, so a swallowed error still fails it.
- Write a test for the guard itself: an outbound call must fail it.

**Reference implementation.** `test/support/block-network.ts` is the Vitest setup file for every test. Any socket or `fetch` attempt throws and fails the test.

### Never reset all mocks globally

`Foundation`

**Why.** A blanket "restore all mocks" call can remove the vendor fakes and the network guard for every later test in the file.

**How.** Reset state through the fakes' own reset helper, which clears recorded calls and responses but keeps the fakes installed.

**Reference implementation.** Never call `vi.restoreAllMocks()` or set `restoreMocks: true` in a Vitest config.

## Legacy tests

### Replace mock-heavy legacy tests when you change their code, not before

`Foundation`

**Why.** Rewriting a whole suite at once is a project nobody finishes. Extending a mock-heavy test adds to the debt.

**How.**

- Leave an existing mock-heavy test alone until you change the code it covers.
- When you do, write an entry-point test for the behavior and delete the old one.
