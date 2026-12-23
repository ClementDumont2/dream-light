# Workflow

How to take a task from the request to a reviewed change. A student, a peer or an agent in a new session can start here, or resume work left by someone else.

The state of the work lives in the **task file**, not in a conversation.

## Start or resume

1. Read [AGENTS.md](../AGENTS.md).
2. Look in [tasks/](./tasks/) for the task and its status.
   - **It exists:** read it, run `git status` and `git log -5`, and continue at the first unchecked step.
   - **It does not:** copy [tasks/TEMPLATE.md](./tasks/TEMPLATE.md) to `tasks/<number>-<short-name>.md`.
3. Leave alone any uncommitted change that is not yours.

A typo or a one-line documentation fix needs no task file.

For a complete example, read [001-keep-dmx-on-failed-switch](./tasks/001-keep-dmx-on-failed-switch.md).

## The cycle

| Step                   | What to do                                                                           | Done when                                            |
| ---------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **1. Prepare**         | Write the goal, the acceptance criteria, the scope and the expected checks           | Someone else could tell whether the task is finished |
| **2. Plan**            | Read the code involved. List the files to change and the test that will prove it     | The human has approved the plan                      |
| **3. Change**          | Work on a branch. Write the failing test first, then the smallest change that passes | The new test passes                                  |
| **4. Check**           | Run the checks below                                                                 | They all pass, or each failure is explained          |
| **5. Review the diff** | Read `git diff` line by line, as if someone else wrote it                            | Every line serves the task                           |
| **6. Document**        | Update what the change made false                                                    | Documentation and code agree                         |
| **7. Hand over**       | Fill in the result in the task file. Commit if the human asked                       | The next person needs nothing else                   |

For a bug, steps 3 to 5 are detailed in the [fix-with-regression-test](./skills/fix-with-regression-test/SKILL.md) skill.

## Checks

```bash
npm run lint
npm run test:lint-rules
npm run typecheck
npm test
```

They also run on every pull request. Add `npm run test:mutation` when you change `main/application`, `main/domain`, `main/adapters` or `shared`.

## Reviewing the diff

- Does it stay in scope, with nothing unrelated?
- Does it respect the [rules](./rules.md)?
- Does each comment pass the [comment strategy](../docs/comments.md)?
- Would the new test fail without the change?
- Is there any secret, database or debug code left?

## Keeping the documentation true

An AI may write or update the documentation, but it is not trusted until it is checked:

1. **Write** the update in the same branch as the code.
2. **Check it against the code**: each file, command and behavior mentioned must exist.
3. **Have a human read it.**
4. **Version it** with the change it describes.

| When you change…                   | Update                                                         |
| ---------------------------------- | -------------------------------------------------------------- |
| Layers, states, use cases, startup | `docs/architecture.md`, `.agents/overview.md`                  |
| A coding or test rule              | `docs/conventions.md`, and `.agents/rules.md` for an invariant |
| A command                          | `AGENTS.md`, `README.md`                                       |
| A trap found or removed            | `.agents/pitfalls.md`                                          |
| What the user sees or installs     | `README.md`                                                    |

Explain a thing once, in `docs/`, and link to it from `.agents/`.
