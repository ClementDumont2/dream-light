# Conventions

The rules for writing code in DreamLight, with the reason behind them. For the overall structure, read [Architecture](./architecture.md) first.

Many rules are checked for you, so you do not have to remember them all:

| Command             | Checks                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`      | Repository and use case methods, message handling, ids, errors, the single DMX writer (`eslint-rules/conventions.mjs`) |
| `npm test`          | Import directions and file names (`test/architecture.test.ts`), plus all the behavior tests                            |
| `npm run typecheck` | Types, and that no message type is forgotten                                                                           |

## Contents

- [Imports between layers](#imports-between-layers)
- [Names and files](#names-and-files)
- [Repositories](#repositories)
- [Use cases](#use-cases)
- [Errors](#errors)
- [IPC messages](#ipc-messages)
- [DMX](#dmx)
- [Ids](#ids)
- [Comments](#comments)
- [Tests](#tests)
- [Commits](#commits)

## Imports between layers

- `renderer → shared ← main`. The main process and the renderer never import each other, and `shared` imports nothing else.
- In the main process, imports point to the center: `adapters → application → domain`.
- A rule needed by both processes, such as the DMX range, goes in `shared`. A rule needed only by the main process goes in `domain` or in the use case.
- Write an interface (a port) only when the core calls the outside world, like the database or DMX. A call that comes **into** the core already points the right way and needs none.
- Only `composition-root.ts` creates adapters. Each object is created once and passed through constructors: no `static instance`, no global `getXxx()`.

## Names and files

Files of `main/` and `shared/` are in kebab-case.

| What                     | Class or interface               | File                         |
| ------------------------ | -------------------------------- | ---------------------------- |
| Port that stores data    | `LightRepository`                | `light.repository.ts`        |
| Its SQLite version       | `SqliteLightRepository`          | `sqlite-light.repository.ts` |
| Port that stores nothing | `Dmx` (named after what it does) | `dmx.ts`                     |
| Use case                 | `ManageLights`                   | `manage-lights.ts`           |

## Repositories

Data are plain types from `shared/types`, and repositories offer simple CRUD methods.

| Method           | Meaning                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `find…`          | May not exist: returns `T \| undefined`, never `null`                                              |
| `get…`           | Must exist: throws otherwise                                                                       |
| `findAll…`       | Always an array, `[]` when empty                                                                   |
| `create(input)`  | Generates the id and returns the new item                                                          |
| `update(entity)` | Takes the whole entity, throws if it does not exist                                                |
| `save…`          | Creates or replaces a value that has a natural key, such as the pan/tilt of a light for a position |
| `delete(id)`     | Added only when a use case needs it                                                                |

- **Do not repeat the entity name**: `lightRepository.findAll()`, not `getAllLights()`. Name the parent when you filter by it: `positionRepository.findAllForLight(lightId)`.
- **Expose only what is used.** Do not offer both `findById` and `getById`.
- **Return only what the caller does not know yet.** `update`, `save…` and `delete` return nothing.
- **Stay synchronous**, because `node:sqlite` is. No `Promise` "just in case".

## Use cases

A use case class covers one intention and has one method per action. We do not write one class per action: everything is injected by hand, and related actions often share state.

- **Location:** `main/application/use-cases/<feature>/<verb>-<entity>.ts`
- **Method names** say what the user wants, not how it is stored: `controlLights.goToPosition(…)`, `animationPlayer.play(…)`. Never `find…`, `upsert…` or `insert…`.
- A use case returns something or throws, so it uses `get…` (must exist) or `list…` (`[]` when empty).
- A plain call to a repository keeps the repository's word: `create`, `update`, `delete`.
- **Dependencies:** a class receives only the ports and use cases it needs.
- **State in memory** lives in one class only. For example, `AnimationPlayer` owns the animations being played.
- **A use case may call another one**, in one direction only. `AnimationPlayer` calls `ControlLights`, so the rules of the light exist in one place. If a loop appears, move the common part to a service that both use.
- No interface for a use case while it has only one implementation.

Move a method to its own `<verb>-<entity>.use-case.ts` file, with a single `execute()` method, only when it needs dependencies its neighbors do not use, or has grown enough to deserve its own tests.

## Errors

- Throw at the place where every caller agrees that it is an error. A missing light always is one, so `lightRepository.getById` throws. A position not set for a light yet is normal, so `findForLight` returns `undefined` and the use case decides.
- Use `Error` with a clear message. It crosses the IPC as text and may be shown to the user.
- Create an error class only if some code catches that type. Define it in `application`, never in an adapter.

## IPC messages

- `shared/messages.ts` is a union of plain objects told apart by `type`. No classes: IPC copies the data and loses the prototype, so `instanceof` and methods would not work.
- Handle messages with `switch (message.type)`, without casts, and a `default` that assigns to `never`. A forgotten message then breaks the build.
- TypeScript checks nothing at runtime, so every input is validated in `adapters/ipc`.
- **Commands** to the lights use the `app-message` channel and go through the current state. **Reads and edits of saved data** use `ipcMain.handle` and call the use case directly.

## DMX

`shared/dmx.ts` describes the supported light: the **Hero Wash 715 HEX LED in 16-channel mode**. Use its constants (`CHANNEL`, `FIXTURE_CHANNELS`), never a number written by hand.

Values are checked at three levels, each with its own role:

1. **`adapters/ipc`** rejects wrong values from the interface, such as a pan outside 0–255.
2. **`ControlLights.write`**, the only place that writes, turns an offset of the light into a channel. It refuses an offset outside the light's range, which would control the light next to it.
3. **`adapters/dmx`** guarantees a byte and a channel from 1 to 512. Without it, the buffer would wrap: 256 would become 0.

- Behavior specific to the light belongs in the use case that writes. For example, asking for a color turns the dimmer up if it is at 0.
- `write` receives the light, not its id, so that a method writing several times reads it only once.
- Add a hardware correction only when you have seen the problem on a real light.

## Ids

Ids are strings: UUIDs generated by the app with `randomUUID`, not by the database. The default data have fixed ids, such as `blinking` or `neutral`, so ids must stay strings.

## Comments

Explain **why**, not **what**. The [comment strategy](./comments.md) is the reference.

## Tests

The tools are Vitest, fast-check (property tests) and StrykerJS (mutation tests).

```bash
npm test              # all tests, with a summary at the end
npm run test:watch    # rerun on change
npm run test:mutation # about a minute, before a pull request
```

**What makes a good test here**

- **It does not lie.** Stryker changes the code on purpose: if the tests still pass, make the assertion stricter, or delete code that has no use.
- **It reads in five seconds.** Arrange, act and assert are separated by blank lines. The test name describes the behavior, in French.
- **It covers what nobody thought of.** When a rule applies to every value, such as the DMX limits, write a fast-check property.

**How tests are organized**

- `test/` mirrors `src/`, and `src/` never imports it.
- `test/support.ts` holds the helpers: `setup()` wires the core, `aLight()` builds a light, `sent()` reads what a light receives.
- **Use the real SQLite repositories**, on a `:memory:` database. They are fast, so fakes would only hide problems.
- **The only fake is `FakeDmx`**, because the serial port is hardware. It keeps raw values, so tests see exactly what the core sends.
- Check the final state, not the list of calls. Use `vi.mock` only for what cannot run in a test: `electron` and `serialport`.
- `test/adapters/ipc.test.ts` goes through the real `compose()`, so it covers the wiring from end to end.
- Control time with `vi.useFakeTimers()`, or the `now` parameter for the gamepad.

**Mutation score:** the threshold in `stryker.config.json` is 97 % and must never go down. To kill a surviving mutant, check why a call was rejected (the message), not only that it was. Some survivors change nothing visible, such as the text of a log: leave them. If results look out of date, add `-- --force`.

## Commits

- The author is the human who makes the commit, with their own Git profile.
- **Never add an AI as author or co-author**, for example with a `Co-Authored-By` line.
