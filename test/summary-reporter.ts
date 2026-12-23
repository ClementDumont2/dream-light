import { relative } from "node:path";
import { styleText } from "node:util";
import type { Reporter, TestCase, TestModule } from "vitest/node";

type Frame = { file: string; line: number };
type Failure = {
  test: TestCase;
  message: string;
  counterexample?: string;
  assertion?: Frame;
  code?: Frame;
};

const EXAMPLES_PER_CAUSE = 3;

const path = (file: string): string => relative(process.cwd(), file);
const at = (frame: Frame): string => `${path(frame.file)}:${frame.line}`;
const percent = (part: number, total: number): string =>
  `${(total === 0 ? 0 : (100 * part) / total).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

function toFailure(test: TestCase): Failure {
  const error = test.result().errors?.[0];
  // fast-check reports "Property failed after N tests"; the actual error is its cause.
  const property = error?.message.startsWith("Property failed");
  const root = (property && error?.cause) || error;
  const frames: Frame[] = [...(root?.stacks ?? []), ...(error?.stacks ?? [])];
  return {
    test,
    message: root?.message.split("\n")[0] ?? "échec sans message",
    counterexample: property
      ? error?.message.split("\n").find((l) => l.startsWith("Counterexample:"))
      : undefined,
    assertion:
      frames.find((f) => f.file === test.module.moduleId) ??
      (test.location && {
        file: test.module.moduleId,
        line: test.location.line,
      }),
    code: frames.find((f) => f.file.includes("/src/")),
  };
}

/**
 * Printed after Vitest's own report, which details each failure (diff, code frame) but scattered
 * in the output and without a pass rate: totals, failing files, then failures grouped by cause,
 * since one bug in src/ usually fails dozens of tests at once.
 */
export default class SummaryReporter implements Reporter {
  onTestRunEnd(testModules: ReadonlyArray<TestModule>): void {
    const tests = testModules.flatMap((m) => [...m.children.allTests()]);
    const failures = tests
      .filter((t) => t.result().state === "failed")
      .map(toFailure);
    const passed = tests.filter((t) => t.result().state === "passed").length;
    const skipped = tests.length - passed - failures.length;
    // A file that cannot even load has no tests to count: listed apart, it must not read as 100 %.
    const broken = testModules.filter((m) => m.errors().length > 0);
    const ok = failures.length === 0 && broken.length === 0;

    const lines = [
      "",
      styleText("bold", "Récapitulatif"),
      `  ${tests.length} tests : ${styleText("green", `${passed} réussis`)}, ` +
        styleText(
          failures.length ? "red" : "dim",
          `${failures.length} en échec`,
        ) +
        (skipped ? `, ${skipped} ignorés` : "") +
        " → " +
        styleText(
          ok ? "green" : "red",
          `${percent(passed, passed + failures.length)} de réussite`,
        ),
      ...this.files(testModules, broken),
      ...this.causes(failures),
      "",
    ];
    console.log(lines.join("\n"));
  }

  private files(
    testModules: ReadonlyArray<TestModule>,
    broken: TestModule[],
  ): string[] {
    const failing = testModules
      .map((m) => {
        const all = [...m.children.allTests()];
        const failed = all.filter((t) => t.result().state === "failed").length;
        return { file: path(m.moduleId), failed, total: all.length };
      })
      .filter((f) => f.failed > 0);
    if (failing.length === 0 && broken.length === 0) return [];
    const width = Math.max(...failing.map((f) => f.file.length), 0);
    return [
      "",
      styleText("bold", "Fichiers en échec"),
      ...failing.map(
        (f) =>
          `  ${f.file.padEnd(width)}  ${styleText("red", `${f.failed}/${f.total} en échec`)}` +
          styleText(
            "dim",
            ` (${percent(f.total - f.failed, f.total)} de réussite)`,
          ),
      ),
      ...broken.map(
        (m) =>
          `  ${path(m.moduleId)}  ` +
          styleText("red", `ne se charge pas : ${m.errors()[0].message}`),
      ),
    ];
  }

  private causes(failures: Failure[]): string[] {
    if (failures.length === 0) return [];
    // Same message from the same line of src/ = same bug. Without a src/ line (a plain assertion
    // mismatch), each test is its own cause.
    const groups = new Map<string, Failure[]>();
    for (const f of failures) {
      const key = f.code ? `${f.message}@${at(f.code)}` : `${f.test.id}`;
      groups.set(key, [...(groups.get(key) ?? []), f]);
    }
    const sorted = [...groups.values()].sort((a, b) => b.length - a.length);
    return [
      "",
      styleText(
        "bold",
        `Causes : ${sorted.length} pour ${failures.length} test${failures.length > 1 ? "s" : ""} en échec`,
      ),
      ...sorted.flatMap((group) => {
        const [first] = group;
        const shown = group.slice(0, EXAMPLES_PER_CAUSE);
        return [
          styleText("red", `  ✗ ${first.message}`) +
            (group.length > 1
              ? styleText("dim", ` (${group.length} tests)`)
              : ""),
          ...(first.code ? [`      code : ${at(first.code)}`] : []),
          ...shown.map(
            (f) =>
              styleText("dim", "      test : ") +
              f.test.fullName +
              styleText("dim", f.assertion ? ` — ${at(f.assertion)}` : "") +
              (f.counterexample ? `\n        ${f.counterexample}` : ""),
          ),
          ...(group.length > shown.length
            ? [
                styleText(
                  "dim",
                  `      … et ${group.length - shown.length} autres`,
                ),
              ]
            : []),
        ];
      }),
    ];
  }
}
