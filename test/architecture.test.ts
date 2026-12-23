import { describe, expect, it } from "vitest";
import { existsSync, globSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

// Rules from docs/architecture.md and docs/conventions.md. Each failure lists the offending "file → import".

const SRC = resolve(__dirname, "../src");

type Import = { file: string; target: string; external: boolean };

const sources = globSync("**/*.{ts,vue}", { cwd: SRC });
const read = (file: string): string => readFileSync(join(SRC, file), "utf8");

const IMPORT = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

/** Relative and @renderer imports become paths from src/ ("main/adapters/…"), packages stay bare. */
function importsOf(file: string): Import[] {
  return [...read(file).matchAll(IMPORT)].map(([, spec]) => {
    if (spec.startsWith("."))
      return {
        file,
        target: relative(SRC, resolve(SRC, dirname(file), spec)),
        external: false,
      };
    if (spec.startsWith("@renderer/"))
      return {
        file,
        target: spec.replace("@renderer/", "renderer/src/"),
        external: false,
      };
    return { file, target: spec, external: true };
  });
}

const allImports = sources.flatMap(importsOf);
const inside = (path: string, folder: string): boolean =>
  path === folder || path.startsWith(folder + "/");

function violations(from: string, forbidden: (i: Import) => boolean): string[] {
  return allImports
    .filter((i) => inside(i.file, from) && forbidden(i))
    .map((i) => `${i.file} → ${i.target}`);
}

describe("sens des imports", () => {
  it("shared n'importe que shared", () => {
    expect(
      violations("shared", (i) => i.external || !inside(i.target, "shared")),
    ).toEqual([]);
  });

  it("le renderer n'importe jamais le main", () => {
    expect(violations("renderer", (i) => inside(i.target, "main"))).toEqual([]);
  });

  it("le main n'importe jamais le renderer ni le preload", () => {
    expect(
      violations(
        "main",
        (i) => inside(i.target, "renderer") || inside(i.target, "preload"),
      ),
    ).toEqual([]);
  });

  it("application n'importe jamais un adapter : elle passe par un port", () => {
    expect(
      violations(
        "main/application",
        (i) =>
          inside(i.target, "main/adapters") ||
          i.target.startsWith("main/composition-root") ||
          i.target.startsWith("main/index"),
      ),
    ).toEqual([]);
  });

  it("domain n'importe ni application ni adapters", () => {
    expect(
      violations(
        "main/domain",
        (i) =>
          inside(i.target, "main/application") ||
          inside(i.target, "main/adapters"),
      ),
    ).toEqual([]);
  });

  it("le cœur (application, domain) n'importe aucun paquet : ni electron, ni SQLite, ni port série", () => {
    expect([
      ...violations("main/application", (i) => i.external),
      ...violations("main/domain", (i) => i.external),
    ]).toEqual([]);
  });

  it("seul composition-root.ts importe les adapters", () => {
    expect(
      allImports
        .filter(
          (i) =>
            inside(i.target, "main/adapters") &&
            !inside(i.file, "main/adapters") &&
            i.file !== "main/composition-root.ts",
        )
        .map((i) => `${i.file} → ${i.target}`),
    ).toEqual([]);
  });

  it("le code de prod n'importe jamais test/ (ni fake, ni builder)", () => {
    expect(
      allImports
        .filter((i) => !i.external && inside(i.target, "../test"))
        .map((i) => `${i.file} → ${i.target}`),
    ).toEqual([]);
  });
});

const pascal = (kebab: string): string =>
  kebab.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());

describe("nommage", () => {
  it("les fichiers du main et de shared sont en kebab-case", () => {
    expect(
      sources.filter(
        (f) =>
          (inside(f, "main") || inside(f, "shared")) &&
          !/^[a-z0-9-]+(\.[a-z]+)*\.ts$/.test(basename(f)),
      ),
    ).toEqual([]);
  });

  it("un port <entite>.repository.ts déclare l'interface <Entite>Repository", () => {
    const ports = sources.filter(
      (f) =>
        inside(f, "main/application/ports") && f.endsWith(".repository.ts"),
    );
    expect(ports.length).toBeGreaterThan(0);
    for (const port of ports) {
      const name = pascal(basename(port, ".repository.ts")) + "Repository";
      expect(read(port), port).toMatch(
        new RegExp(`export default interface ${name}\\b`),
      );
    }
  });

  it("un adapter sqlite-<entite>.repository.ts déclare Sqlite<Entite>Repository qui implémente son port", () => {
    const adapters = sources.filter(
      (f) =>
        inside(f, "main/adapters/database") && f.endsWith(".repository.ts"),
    );
    expect(adapters.length).toBeGreaterThan(0);
    for (const adapter of adapters) {
      const entity = basename(adapter, ".repository.ts").replace(
        /^sqlite-/,
        "",
      );
      const port = `${pascal(entity)}Repository`;
      expect(read(adapter), adapter).toMatch(
        new RegExp(`export default class Sqlite${port} implements ${port}\\b`),
      );
      expect(
        existsSync(join(SRC, `main/application/ports/${entity}.repository.ts`)),
        `port manquant pour ${adapter}`,
      ).toBe(true);
    }
  });

  it("un use case <verbe>-<entite>.ts exporte par défaut la classe <VerbeEntite>", () => {
    const useCases = sources.filter((f) =>
      inside(f, "main/application/use-cases"),
    );
    expect(useCases.length).toBeGreaterThan(0);
    for (const useCase of useCases) {
      const name = pascal(basename(useCase, ".ts"));
      expect(read(useCase), useCase).toMatch(
        new RegExp(`export default class ${name}\\b`),
      );
    }
  });
});

describe("conventions", () => {
  it("pas de singleton global dans le main : tout passe par composition-root", () => {
    expect(
      sources.filter(
        (f) =>
          inside(f, "main") &&
          /static\s+(readonly\s+)?instance\b|getInstance\s*\(/.test(read(f)),
      ),
    ).toEqual([]);
  });

  it("les messages IPC sont des types, pas des classes (le prototype ne survit pas à l'IPC)", () => {
    expect(read("shared/messages.ts")).not.toMatch(/\bclass\s/);
  });
});
