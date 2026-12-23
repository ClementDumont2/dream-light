# 001 - Keep the DMX interface running when a switch fails

**Status:** waiting for review

This task also serves as the worked example of the [workflow](../workflow.md).

## Goal

In the settings, choosing a DMX interface that does not open cut the one that was working. During a show, a wrong click stopped the control of every light. The working interface must stay in use.

**To reproduce:** connect to a working interface, then choose a port that is listed but cannot be opened, for example one used by another program. The error is shown, and the interface becomes disconnected.

## Acceptance criteria

- [x] After a failed switch, the previous interface sends DMX again
- [x] The error about the chosen port is still shown
- [x] If no interface was running, a failed switch starts none
- [x] The port that failed is not remembered for the next launch

## Scope

- **Included:** `ConnectDmx.connect` and its tests
- **Not included:** the look of the settings screen, automatic reconnection when a cable is unplugged

## Expected checks

- [x] `npm run lint`
- [x] `npm run test:lint-rules`
- [x] `npm run typecheck`
- [x] `npm test`
- [x] `npm run test:mutation`
- [ ] Manual check with a real USB-DMX adapter: follow the steps above, the lights must keep responding

## Plan

- **Cause:** `connect` stops the current port before opening the new one, and nothing restarts it on failure.
- **Test:** in `test/application/connect-dmx.test.ts`, a failed switch must leave the previous port running.
- **Change:** in `connect`, remember the port in use, restart it if the new one fails, then throw the original error.
- **Rejected:** opening the new port before closing the old one. Choosing the same port again would fail, because it is still in use.
- **Risk:** the previous port may be gone too. The user must still see the error about the port they chose.

Approved by: the maintainer asked for a full demonstration of the cycle. The choice of this bug and this plan still need their review.

## Progress

- [ ] Plan approved
- [x] Failing test written
- [x] Code changed
- [x] Checks passed
- [x] Diff reviewed by the agent
- [ ] Diff reviewed by a human
- [x] Documentation updated

## Result

**Before the fix**, the new test failed for the expected reason:

```
× un port qui ne s'ouvre pas ne coupe pas l'interface qui marchait
AssertionError: expected false to be true
```

**After the fix**, 279 tests pass, lint and typecheck pass, and the mutation score is 98.13 % (100 % for `connect-dmx.ts`).

- One existing test asserted the wrong behavior: it expected the interface to be stopped after a failed switch. That line was removed.
- `FakeDmx.broken` is now a list, to simulate two ports that do not open.
- `docs/architecture.md` describes the new behavior.

**Remaining:** the manual check with real hardware, and the human review.
