# Overview

Short map of the app. Full explanations and vocabulary: [docs/architecture.md](../docs/architecture.md).

## Purpose

Let a non-technical operator register DMX lights, aim them (mouse or gamepad), save positions, and create and play animations. One installed app, one DMX universe, one USB-DMX serial adapter.

## How it runs

1. `src/main/index.ts` starts Electron, picks the database path and calls `compose()`.
2. `src/main/composition-root.ts` creates every adapter, use case and state, once.
3. The renderer calls `window.api` (`src/preload/index.ts`), typed by `src/shared/api.ts`.
4. `src/main/adapters/ipc/register-ipc.ts` validates the input, then:
   - light commands (`app-message`) → `StateMachine` → current state → use case;
   - reads and edits (`ipcMain.handle`) → use case.
5. `ControlLights` writes to the `Dmx` port. `src/main/adapters/dmx/dmx.ts` sends the whole frame in a loop.

The route decides the state: each entry of `src/renderer/router.ts` has a `meta.state`, sent to the main process after each navigation.

## Where things are

| Topic                     | Files                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| Lights                    | `use-cases/lights/`, `shared/lights.ts` (range rules), `views/LightNew.vue`, `components/lights/` |
| DMX channels of the light | `shared/dmx.ts`                                                                                   |
| Positions                 | `use-cases/positions/`, `views/Positions.vue`                                                     |
| Animations: data          | `shared/types/animations.ts`, `use-cases/animations/manage-animations.ts`                         |
| Animations: playback      | `use-cases/animations/animation-player.ts`                                                        |
| Animations: editor        | `views/Animation.vue`, `components/animation/`                                                    |
| Default animations        | `adapters/database/seed/*.json`, inserted by `seedDefaults`                                       |
| DMX interface choice      | `use-cases/dmx/connect-dmx.ts`, `views/Settings.vue`                                              |
| Gamepad                   | `composables/useGamepad.ts`, `domain/controller.ts`                                               |
| Database schema           | `adapters/database/sqlite-database.ts`                                                            |
| Styles                    | `assets/base.css` (design tokens), `assets/main.css` (shared classes)                             |

Paths are relative to `src/main/application` for `use-cases/`, `src/main` for `adapters/` and `domain/`, `src/renderer/src` for `views/`, `components/`, `composables/` and `assets/`, and `src` for `shared/`.
