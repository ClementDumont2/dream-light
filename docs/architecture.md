# Architecture

DreamLight is a desktop app that controls DMX moving-head lights. You register your lights, aim them, save positions, and build animations with blocks, without writing code.

This page explains how the app is built and where new code goes. For naming and coding rules, see [Conventions](./conventions.md).

## Vocabulary

| Word           | Meaning                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **DMX**        | The protocol used to control stage lights. One **universe** is 512 **channels**, each holding a value from 0 to 255.                 |
| **Light**      | A moving head (_lyre_ in the French UI). It listens to a range of consecutive channels, for example 1 to 16.                         |
| **Pan / tilt** | Horizontal / vertical movement of a light.                                                                                           |
| **Dimmer**     | Overall brightness. At 0, no color is visible.                                                                                       |
| **Position**   | A named place to aim at, shared by all lights. Its pan/tilt values are saved **per light**, because each light hangs somewhere else. |
| **Animation**  | A list of **steps**. The **actions** inside one step run together, and the next step waits for all of them.                          |

## The big picture

The app is an [Electron](https://www.electronjs.org) app, so it has two processes that only talk through messages (IPC):

- the **renderer** shows the interface (Vue);
- the **main** process does the work: it owns the database, the serial port and all the logic.

The main process follows a **hexagonal architecture** (ports and adapters). The core holds the logic and knows nothing about SQLite or the serial port. It only declares what it needs, as interfaces called **ports**, and **adapters** provide it.

```mermaid
flowchart LR
  subgraph renderer["Renderer"]
    UI["Vue interface"]
  end
  subgraph preload["Preload"]
    API["window.api"]
  end
  subgraph main["Main process"]
    IPC["adapters/ipc<br/>checks every input"]
    subgraph core["Core"]
      States["states<br/>what is allowed now"]
      UseCases["use-cases<br/>what the user wants"]
      Domain["domain<br/>pure calculations"]
      Ports(["ports<br/>interfaces"])
    end
    DB["adapters/database"]
    DMX["adapters/dmx"]
  end
  UI --> API --> IPC
  IPC -- commands --> States --> UseCases
  IPC -- reads and edits --> UseCases
  States --> Domain
  UseCases --> Ports
  DB -. implements .-> Ports
  DMX -. implements .-> Ports
  DB --> SQLite[("SQLite file")]
  DMX --> Serial["Serial port"] --> Lights["DMX lights"]
```

**Why this structure?** The core can be tested without any hardware, and the database or the DMX output can be replaced without touching the logic.

## The four folders of `src/`

| Folder      | Role                                                              | May import from `src/`   |
| ----------- | ----------------------------------------------------------------- | ------------------------ |
| `shared/`   | What both processes need: types, messages, API, DMX rules         | nothing outside `shared` |
| `main/`     | Logic, database, serial port, operating system                    | `shared`                 |
| `preload/`  | Bridge between the two processes, no logic                        | `shared`                 |
| `renderer/` | The interface. Reaches the main process only through `window.api` | `shared`                 |

Inside `main/`, imports always point to the center: `adapters → application → domain`.

These rules are checked by `test/architecture.test.ts`, so a wrong import fails the tests.

## Inside the main process

### The core: `main/application` and `main/domain`

**`use-cases/`** hold what the user can do. One class per intention:

| Class              | What it does                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `ManageLights`     | List, create and edit lights. Refuses invalid or overlapping channel ranges.                                              |
| `ControlLights`    | Color, pan, tilt, dimmer, go to a position. **The only place that writes DMX values.**                                    |
| `ManagePositions`  | List and create positions, choose the default one, save pan/tilt for a light                                              |
| `ManageAnimations` | List, create, edit and delete animations                                                                                  |
| `AnimationPlayer`  | Play and stop animations, one per light. Writes through `ControlLights`.                                                  |
| `ConnectDmx`       | List serial ports, connect to the chosen one and remember it. Goes back to the previous one if the new one does not open. |

**`states/`** are the modes of the app. Each screen forces one state, which decides which commands are accepted:

| State             | Screens                                       | Accepts                                                                   |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| `home-state`      | Home, new light, running animations, settings | Playing and stopping animations                                           |
| `test-state`      | Test                                          | Free control of one light: color, pan/tilt, positions, gamepad, animation |
| `position-state`  | Positions                                     | Aiming one light: pan/tilt, gamepad, start from a position                |
| `animation-state` | Animation editor                              | Playing and stopping the edited animation                                 |

A command that the current state does not handle is ignored. Animations pause when a state is left, and resume in the next state that allows them.

**`ports/`** are the interfaces the core needs from outside: `LightRepository`, `PositionRepository`, `AnimationRepository`, `SettingRepository` and `Dmx`.

**`domain/`** holds pure calculations. Today it is only `controller.ts`, which turns a gamepad stick into a pan/tilt speed.

### The adapters: `main/adapters`

- **`ipc/`** receives the calls from the renderer. It is the **trust boundary**: every input is checked here before it reaches the core.
- **`database/`** stores data in SQLite (`node:sqlite`), one file per repository. `seed/` holds the default animations (blinking, rainbow, sweep), written to the database when it is created. After that, they are normal animations that the user can edit or delete.
- **`dmx/`** sends the 512 channels in a loop on the serial port.

### Startup and shutdown

`composition-root.ts` is the only file that creates the adapters and connects them to the use cases. `index.ts` runs the app:

1. Find the database: `DATABASE_PATH`, or the user's data folder when it is not set.
2. Call `compose()`, which opens the database and fills it if it is new.
3. Connect to the DMX interface. If that fails, the app still opens, so lights and animations can be prepared without hardware.
4. Start in `home-state`, then open the window.

When the app closes, it leaves the current state, turns the dimmers off and closes the serial port.

## Follow a request

### A command: "go to a position"

Commands change what the lights do. They go through the current state.

```mermaid
sequenceDiagram
  participant UI as Renderer
  participant IPC as adapters/ipc
  participant State as TestState
  participant Control as ControlLights
  participant DMX as adapters/dmx
  UI->>IPC: goToPosition(positionId)
  IPC->>IPC: Is the input valid?
  IPC->>State: GoToPosition message
  State->>Control: goToPosition(lightId, positionId)
  Control->>Control: Read the light and its pan/tilt
  Control->>DMX: update(channels)
  Note over DMX: Sent with the next frame
```

### Everything else: "list the lights"

Reads and edits of saved data do not depend on the current mode, so they skip the states:

`renderer → preload → adapters/ipc → ManageLights.list → LightRepository.findAll`

## Where does my code go?

| I want to add…                                   | It goes in                                    |
| ------------------------------------------------ | --------------------------------------------- |
| A type sent between the two processes            | `shared/types`                                |
| A rule used by the form **and** the main process | `shared`                                      |
| A calculation used only by the main process      | `main/domain`                                 |
| A new user action                                | A method of an existing use case              |
| A new mode                                       | A state in `application/states`               |
| Access to a new external system (file, network…) | A port in `application/ports` and an adapter  |
| A new call from the interface                    | `shared/api.ts`, `preload` and `adapters/ipc` |
| Something on screen                              | `renderer`                                    |
