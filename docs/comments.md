# Comment strategy

**This page is the reference for every comment in this repository, written by a human or by an AI agent.**

## The rule: explain why, not what

A comment carries what the code cannot say: the intent, the reason for an approach, an external constraint, or an invariant that must not be broken.

The code is the source of truth for **what** it does and **how**. Repeating it in words creates a second copy that nobody checks. It drifts, and ends up lying.

## Should I write this comment?

Use these tests on any comment. If it only matches the last column, delete it.

| Test                | Ask yourself                                                                                                       | Reject                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| **Not recoverable** | If I delete it, can a competent peer find this information again from the code?                                    | Anything that can be deduced from the code      |
| **Answers "why"**   | Does it say why this exists, why this approach, why not the obvious alternative, or why this magic number?         | Step-by-step narration                          |
| **Ages well**       | If the code changes and the comment does not, does it become false, not just incomplete?                           | Comments tied to names, order or line numbers   |
| **External anchor** | Does it point outside the file: ticket, spec, OS bug, incident, wire contract?                                     | Narration that only talks about itself          |
| **Surprise**        | Without it, would a reader see a bug, a typo or dead code (empty catch, sleep, deliberate off-by-one, workaround)? | Comments on ordinary, idiomatic code            |
| **Decision**        | Does it record a trade-off ("X rather than Y because Z", "must stay sorted because…")?                             | A state without the constraint that produced it |

## Examples from this repository

Good: explains a surprising constant and what breaks without it.

```ts
// A looping animation made only of instant actions would never yield: the stop message could not get in.
const LOOP_PAUSE_MS = 25;
```

Good: records a decision and its reason.

```ts
// node:sqlite rather than better-sqlite3: no native module to rebuild for each Electron version.
```

Bad: repeats the code.

```ts
// Set running to false
this.running = false;
```

## Why it matters

Code and comments describe the same system and are both maintained by hand, but only the code is run and tested. A comment about the **what** gives every refactor two things to update. When the second is forgotten, the comment becomes a lie that no compiler or test catches.

Intent changes far less often than implementation, so a comment about the **why** lives longer and costs less.

Noise also has a cost for the reader. Each useless comment teaches people to skip all of them, including the one that explains a critical workaround.

This view is shared by Kernighan & Pike, McConnell, Ousterhout and Martin.
