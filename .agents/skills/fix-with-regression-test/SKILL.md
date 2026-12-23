---
name: fix-with-regression-test
description: Fix a bug in DreamLight with a test that fails before the fix and passes after. Use for any bug report, wrong behavior or crash.
---

# Fix a bug with a regression test

1. **Describe it** in a task file: what happens, what should happen, how to reproduce it.
2. **Find the cause.** Follow the real path, from the renderer to the adapter. Look for every caller of the faulty code, and fix the shared cause rather than one symptom.
3. **Write the test first**, in the file of `test/` that mirrors the faulty one. Name it after the expected behavior, in French. Use the helpers of `test/support.ts`.
4. **See it fail, for the right reason:**

   ```bash
   npx vitest run test/<path>.test.ts
   ```

   If it passes, it does not reproduce the bug. If it fails for another reason, fix the test. Keep the failure message for the task file.

5. **Fix** with the smallest change at the cause.
6. **See it pass**, then run all the checks of the [workflow](../../workflow.md#checks).
7. **Look for the same mistake elsewhere.** Fix it if it is the same cause, otherwise report it.
8. **Review the diff and update the documentation**, as described in the workflow.

An existing test may assert the wrong behavior. You may change it, but say so in the task file, with the reason.

If the bug cannot be tested automatically, for example because it needs a real light, write the manual steps in the task file and say who still has to run them.
