# Rules

What must stay true after your change. Reasons and naming rules: [docs/conventions.md](../docs/conventions.md).

## Architecture

- Imports: `renderer → shared ← main`, and `adapters → application → domain` inside the main process.
- `application` and `domain` import no npm package and no adapter. They go through a port.
- Only `composition-root.ts` creates adapters. No singleton.

## Invariants

- **One DMX writer.** Only `ControlLights.write` calls `dmx.update`.
- **A light never writes outside its own channels.**
- **Every renderer input is validated in `adapters/ipc`**, even if TypeScript says it is typed.
- **Only a listed serial port can be opened** from the interface, not any path.
- **One animation per light**, owned by `AnimationPlayer`.
- **An existing database is never reseeded or wiped** in an installed app.
- **Saved values are a contract.** Users have databases with ids, `ActionType` values and setting keys in them. That includes the `"go-to-postion"` typo: renaming it needs a migration.
- **The app starts without DMX hardware and without a `.env` file.**

## Code

- Comments: [docs/comments.md](../docs/comments.md) is the only reference.
- Code, comments and documentation are in English. Interface texts and test names are in French.
- Reuse what exists before adding a file, an abstraction or a dependency.
- Never lower a threshold, skip a test or disable a lint rule to make a check pass.

## Security

- Never commit `.env`, a database or a secret.
- GitHub Actions stay pinned to a full commit SHA, with minimal `permissions`. No `pull_request_target`, no self-hosted runner: this repository is public.
