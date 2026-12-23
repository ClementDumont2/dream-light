# Pitfalls

Things that look fine and are not.

| Trap                                       | What to know                                                                                                                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Database wiped in development              | With `NODE_ENV=development` and no `RESET_DATABASE`, each launch deletes the database. `.env.example` sets it to `false`. Do not launch the app on someone's data without checking their `.env`. |
| New default animation does not show up     | `seed/` is only read when the database is created.                                                                                                                                               |
| `import.meta.glob` in `sqlite-database.ts` | Vite needs literal arguments. The `Stryker disable` comments around it are required: without them, mutation tests fail to start.                                                                 |
| Database schema change                     | `CREATE TABLE IF NOT EXISTS` does not change an existing table. There is no migration system yet, so installed apps would keep the old schema.                                                   |
| Other light models                         | `shared/dmx.ts` describes one model, the Hero Wash 715 in 16-channel mode.                                                                                                                       |
| Color with no light                        | Colors are only visible when the dimmer is above 0.                                                                                                                                              |
| Changing the serial port                   | The previous DMX loop can still be waking up. It is bound to its own port on purpose.                                                                                                            |
| Lint errors in `.stryker-tmp/`             | Left by an interrupted mutation run. Delete that folder.                                                                                                                                         |
| Installers                                 | Each one is built on its own OS, in the Release workflow.                                                                                                                                        |
| No new release after a merge               | Release builds, but publishes nothing, when the version in `package.json` already has a release. Bump it to ship.                                                                                |
| Hardware                                   | Tests use `FakeDmx`. Passing tests do not prove that a real light responds: say so in your report.                                                                                               |
