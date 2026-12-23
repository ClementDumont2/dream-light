# Recipes

Files to change for frequent additions. Start with a failing test, and finish with the checks of the [workflow](./workflow.md).

## Add an animation block

1. `src/shared/types/animations.ts`: add the `ActionType` value and its shape in `Action`. The value is saved in databases, so choose it well.
2. `src/main/adapters/ipc/register-ipc.ts`: validate it in `toAction`.
3. `src/main/application/use-cases/animations/animation-player.ts`: run it in `runAction`, through `ControlLights`.
4. `src/renderer/src/components/animation/blocks.ts`: add its label and category in `BLOCKS`, then its default and input value.
5. Tests: `animation-player.test.ts` and `ipc.test.ts`.

`npm run typecheck` points at the places you forgot.

## Add a call from the interface

1. Add the method to a use case.
2. `src/shared/api.ts`: declare it.
3. `src/preload/index.ts`: forward it.
4. `src/main/adapters/ipc/register-ipc.ts`: validate the input and call the use case.
5. Tests: the use case, and the rejected inputs in `ipc.test.ts`.

If it is a command to the lights, add it to `src/shared/messages.ts` instead of a new channel. Every state must then handle or ignore it.

## Add a screen

1. Create the view in `src/renderer/src/views/`. Reuse the classes of `assets/main.css`.
2. `src/renderer/router.ts`: add the route with an existing `meta.state`.
3. Only if the screen needs its own rules: add a name to `STATE_NAMES`, a class in `application/states/`, and create it in `composition-root.ts`.

## Store something new

1. Port in `application/ports/`, SQLite version in `adapters/database/`, table in `SCHEMA`.
2. Create it in `composition-root.ts`.
3. Test it on the real repository, with `setup()` from `test/support.ts`.
