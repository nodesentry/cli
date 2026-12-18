# Writing for People

Read this before writing text a person will read: a PR body, a review comment, a status update, a plan or a doc.

The reader is scanning between tasks. Every rule here serves that reader.

### Put the point in the first line

`Foundation`

**Why.** Most readers stop after the first line or two. If the problem, the decision or the result is in paragraph three, it is not read.

**How.** Open with the problem, the decision or the result. Context follows for those who keep reading.

### Use literal words, short sentences and one idea per sentence

`Foundation`

**Why.** Figurative language and long sentences make the reader translate before they understand. Non-native readers pay twice.

**How.** Write "the scan takes 4 seconds for 1,000 packages", not an image of it. One idea per sentence. Switch to a list at three or more items.

### State each fact once, and name things exactly

`Foundation`

**Why.** A fact repeated in two places drifts. A vague reference ("the config", "that endpoint") sends the reader searching.

**How.** Name the `file:line`, the PR, the flag, the exact error text. Write a PR number as a link. Link to the place that owns a fact instead of repeating it.

### Say what you verified, and what you did not

`Foundation`

**Why.** A reader cannot tell a tested claim from a guess unless the text says so. A hidden gap becomes their bug.

**How.** State verified things as fact. Say plainly what was not verified: "Not tested against a real n8n."

### Give every problem you raise a one-line fix

`Foundation`

**Why.** A problem with no proposed fix hands the thinking back to the reader.

**How.** After each problem, one line: what to change.

### Scale length to the work, and never add an estimate unasked

`Foundation`

**Why.** A one-line fix with a page of description is not read. An estimate nobody asked for becomes a commitment.

**How.** A one-line fix gets a three-line PR body. Add a time, effort or size estimate only after the person asking confirms they want one.

### State the decided solution, not every option considered

`Foundation`

**Why.** Text that lists alternatives invites relitigating a decision already made, and the implementer cannot tell which option is the plan.

**How.** A PR body states the problem and the chosen change. A comparison of options belongs in the plan, before code is written (see [`planning.md`](planning.md#bring-options-to-the-user-at-a-real-fork-do-not-pick-silently)).

### Keep social and community posts short and to the point

`Foundation`

**Why.** A reply on a forum, Reddit, Hacker News or social media is read by people who did not ask for a lecture. Background they already know, every option the docs list, and closing morals read as talking down, and the one useful fact gets lost.

**How.**

- Lead with the one fact or fix the thread is missing. Add the reason only if it is not obvious.
- Say only what the thread needs. No recap of the docs, no list of alternatives, no closing lesson.
- Aim for a few short sentences, plus a snippet or link if needed.
- Do not explain what the readers already know, and do not repeat what others in the thread said.
