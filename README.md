[![MIT License](https://img.shields.io/badge/License-MIT-green.svg)](https://choosealicense.com/licenses/mit/)

![GitHub package.json version](https://img.shields.io/github/package-json/v/ClementDumont2/dream-light)
# DreamLight

Create animations for your DMX lights in seconds, with a Scratch-like block editor. Made for small teams, no technical knowledge needed. DreamLight is an open source project, made for my studies at Diiage.
## Author

- [@ClementDumont2](https://www.github.com/ClementDumont2)
## Features

- Scratch-like editor to create light animations
- Three built-in animations: blinking, rainbow and sweep
- Play animations on several lights at once
- Test your lights live: color, movement and intensity
- Control your lights with a gamepad
- Save positions and reuse them in your animations
- Choose your DMX interface in the settings
- Cross platform: Windows, macOS and Linux

## Environment Variables

***These variables are only needed for development**. The installed app works without them. Copy `.env.example` to `.env` to get started.*

- **NODE_ENV**: set it to development
- **DMX_DEFAULT_PORT**: serial port used until you choose one in the settings, for example `/dev/ttyUSB0` (Linux) or `COM3` (Windows)
- **DATABASE_PATH**: path of the SQLite database file
- **RESET_DATABASE**: set it to true to start with a new database on each launch. This deletes your saved data.


## Usage/Examples

1. Plug in your USB-DMX adapter.
2. Open the settings with the gear icon, top right, then choose your DMX interface.
3. Add a light with its name and its DMX channels.
4. Test its color and movement.
5. Create an animation with the blocks, then play it on your lights.

The interface is in French. DreamLight supports the **Hero Wash 715 HEX LED in 16-channel mode**: other lights may use different channels and not respond correctly.

## Installation

Download the installer for your system from the Releases page:

- **Windows**: the .exe file
- **macOS**: the arm64 .dmg for Apple Silicon, the x64 .dmg for Intel
- **Linux**: the .AppImage or .deb file

**The installers are not signed with a paid certificate, so Windows and macOS show a warning on first launch.**

On Linux, your user needs access to the serial port. Run this command, then log out and back in:

`sudo usermod -aG dialout $USER`
## Run Locally

You need Node.js 24.

Clone the project :

```bash
git clone https://github.com/ClementDumont2/dream-light.git
```

Go to the project directory
```bash
cd dream-light
```

Install dependencies
```bash
npm ci
```

Create your .env file
```bash
cp .env.example .env
```

Start the app
```bash
npm run dev
```
## Running Tests

To run tests, run the following commands

Vitest :
```bash
  npm run test
```

Stryker (mutation testing) :
```bash
npm run test:mutation
```

Typecheck :
```bash
npm run typecheck
```

## Documentation

- [Architecture](docs/architecture.md): how the app is built and where new code goes
- [Conventions](docs/conventions.md): the rules for writing code and tests
- [Comment strategy](docs/comments.md): when to write a comment
- [AGENTS.md](AGENTS.md): entry point for AI agents, with the [task workflow](.agents/workflow.md)
