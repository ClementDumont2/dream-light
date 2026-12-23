# AGENTS.md

Entry point for every AI agent working in this repository. Read this page first, then only the files your task needs.

## Project

DreamLight is an open source desktop app (Electron, Vue, TypeScript, SQLite) that controls DMX moving-head lights and builds light animations with Scratch-like blocks. The interface is in French, for non-technical users.

## Commands

Node.js 24 is required.

| Goal                | Command                                               |
| ------------------- | ----------------------------------------------------- |
| Install             | `npm ci`                                              |
| Run in development  | `cp .env.example .env`, then `npm run dev`            |
| Lint                | `npm run lint`                                        |
| Test the lint rules | `npm run test:lint-rules`                             |
| Typecheck           | `npm run typecheck`                                   |
| Tests               | `npm test`                                            |
| One test file       | `npx vitest run test/application/connect-dmx.test.ts` |
| Mutation tests      | `npm run test:mutation`                               |

## Rules that always apply

1. **Follow the [workflow](.agents/workflow.md)**: task, plan, code, checks, diff review, documentation.
2. **Never add an AI as author or co-author of a commit.** No `Co-Authored-By` or "Generated with" line. Use the Git profile of the human who commits, as already configured: never change it.
3. **Commit, push, merge or publish only when the human asks.** A merge into `main` starts the Release workflow.
4. **Comments follow [docs/comments.md](docs/comments.md)**, which overrides your own habits: why, not what.
5. **Respect the layers** and the invariants in [rules.md](.agents/rules.md).
6. **Report honestly.** Say which checks you ran, which failed and what you could not test, such as real DMX hardware.

## Where to look

| You need to…                         | Read                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| Discover the app and find a file     | [.agents/overview.md](.agents/overview.md)                                          |
| Change code                          | [.agents/rules.md](.agents/rules.md) and [docs/conventions.md](docs/conventions.md) |
| Start or resume a task               | [.agents/workflow.md](.agents/workflow.md) and [.agents/tasks/](.agents/tasks/)     |
| Fix a bug                            | [fix-with-regression-test](.agents/skills/fix-with-regression-test/SKILL.md)        |
| Add a block, an IPC call or a screen | [.agents/recipes.md](.agents/recipes.md)                                            |
| Avoid known traps                    | [.agents/pitfalls.md](.agents/pitfalls.md)                                          |
| Understand the design in depth       | [docs/architecture.md](docs/architecture.md)                                        |

If the documentation and the code disagree, the code is right: fix the documentation in the same change.
