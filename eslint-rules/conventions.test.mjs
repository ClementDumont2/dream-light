// node --test eslint-rules/
import { describe, it } from "node:test";
import { RuleTester } from "eslint";
import tseslint from "@electron-toolkit/eslint-config-ts";
import conv from "./conventions.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
const t = new RuleTester({ languageOptions: { parser: tseslint.parser } });
const f = (p) => `/x/src/${p}`;

t.run("repository-methods", conv.rules["repository-methods"], {
  valid: [
    {
      code: `export default interface LightRepository { findAll(): L[]; getById(id: string): L; create(i: I): L; update(l: L): void }`,
      filename: f("main/application/ports/light.repository.ts"),
    },
  ],
  invalid: [
    {
      code: `export default interface LightRepository { getAllLights(): L[] }`,
      filename: f("main/application/ports/light.repository.ts"),
      errors: 1,
    },
    {
      code: `export default interface LightRepository { findById(id: string): L | null }`,
      filename: f("main/application/ports/light.repository.ts"),
      errors: 2,
    },
  ],
});

t.run("exhaustive-type-switch", conv.rules["exhaustive-type-switch"], {
  valid: [
    {
      code: `switch (m.type) { case "a": break; default: { const _: never = m } }`,
    },
  ],
  invalid: [
    {
      code: `switch (m.type) { case "a": f(m as A); break; default: break }`,
      errors: 2,
    },
  ],
});

t.run("no-numeric-ids", conv.rules["no-numeric-ids"], {
  valid: [{ code: `let lightId: string` }],
  invalid: [{ code: `function f(lightId: number) {}`, errors: 1 }],
});

t.run("use-case-methods", conv.rules["use-case-methods"], {
  valid: [
    {
      code: `export default class ManageLights { list() {} }`,
      filename: f("main/application/use-cases/lights/manage-lights.ts"),
    },
  ],
  invalid: [
    {
      code: `export default class ManageLight { findById() {} }`,
      filename: f("main/application/use-cases/lights/manage-lights.ts"),
      errors: 1,
    },
  ],
});
