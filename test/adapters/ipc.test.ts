import { beforeEach, describe, expect, it, vi } from "vitest";
import * as fc from "fast-check";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AppMessageType } from "../../src/shared/messages";
import { isValidLight } from "../../src/shared/lights";
import { CHANNEL } from "../../src/shared/dmx";
import Light from "../../src/shared/types/lights";
import { Position } from "../../src/shared/types/positions";

type Listener = (event: unknown, ...args: unknown[]) => unknown;

// Stands in for Electron's ipcMain: records what registerIpc plugs, so tests call it like the renderer.
const ipc = vi.hoisted(() => ({
  on: {} as Record<string, Listener>,
  handle: {} as Record<string, Listener>,
}));
vi.mock("electron", () => ({
  ipcMain: {
    on: (channel: string, f: Listener) => (ipc.on[channel] = f),
    handle: (channel: string, f: Listener) => (ipc.handle[channel] = f),
  },
}));

import compose, { App } from "../../src/main/composition-root";
import { openSqliteDatabase } from "../../src/main/adapters/database/sqlite-database";

const invoke = (channel: string, ...args: unknown[]): unknown =>
  ipc.handle[channel]({}, ...args);
const send = (message: unknown): unknown => ipc.on["app-message"]({}, message);
/** Why the last command was rejected: "app-message" has no reply, the reason only goes to the log. */
const rejection = (): string => {
  const error = vi.mocked(console.error).mock.calls.at(-1)?.[2];
  return error instanceof Error ? error.message : "(not rejected)";
};

let app: App;
let light: Light;
const sentOn = (offset: keyof typeof CHANNEL): number =>
  app.dmx.getChannels()[light.dmxStart - 1 + CHANNEL[offset]];

beforeEach(async () => {
  vi.stubEnv("DATABASE_PATH", ":memory:");
  vi.stubEnv("DMX_DEFAULT_PORT", "/dev/null"); // never opened: start() is not called
  vi.spyOn(console, "error").mockImplementation(() => {});
  app = compose();
  await app.stateMachine.startStateMachine();
  light = invoke("add-light", { name: "A", dmxStart: 1, dmxEnd: 16 }) as Light;
});

const preload = readFileSync(
  resolve(__dirname, "../../src/preload/index.ts"),
  "utf8",
);

describe("câblage IPC", () => {
  it("chaque canal appelé par le preload a un handler dans le main", () => {
    const invoked = [...preload.matchAll(/invoke\(\s*"([^"]+)"/g)].map(
      (m) => m[1],
    );
    const sent = [...preload.matchAll(/send\(\s*"([^"]+)"/g)].map((m) => m[1]);

    expect(invoked.length).toBeGreaterThan(0);
    expect(invoked.filter((c) => !ipc.handle[c])).toEqual([]);
    expect(sent.filter((c) => !ipc.on[c])).toEqual([]);
  });

  it("lit l'état DMX", () => {
    expect(invoke("get-dmx-state")).toMatchObject({ connected: false });
  });

  it("lit les réglages DMX", async () => {
    expect(await invoke("get-dmx-settings")).toMatchObject({
      port: "/dev/null",
    });
  });

  it.each([undefined, "", 3])("refuse le port DMX %s", (port) => {
    expect(() => invoke("connect-dmx", port)).toThrow("Invalid DMX port");
  });

  it("refuse un fichier qui n'est pas un port série", async () => {
    await expect(invoke("connect-dmx", "/dev/null")).rejects.toThrow(
      "Interface introuvable : /dev/null",
    );
  });
});

describe("commandes valides : elles atteignent le cœur", () => {
  beforeEach(() => {
    send({ type: AppMessageType.ForceState, data: "test-state" });
    send({ type: AppMessageType.SelectLight, data: light.id });
  });

  it("force-state change de mode", () => {
    expect(app.stateMachine.currentState?.type).toBe("test-state");
  });

  it.each([0, 255])("accepte le pan limite %i", (pan) => {
    app.controlLights.setPan(light.id, 7);

    send({ type: AppMessageType.SetPan, data: pan });

    expect(sentOn("pan")).toBe(pan);
  });

  it("transmet un tilt", () => {
    send({ type: AppMessageType.SetTilt, data: 255 });

    expect(sentOn("tilt")).toBe(255);
  });

  it.each([
    ["#00ff00", 0, 255],
    ["0f0", 0, 255],
    ["#1A2b3C", 0x1a, 0x2b],
  ])("accepte la couleur %s", (color, red, green) => {
    send({ type: AppMessageType.SetColor, data: color });

    expect([sentOn("red"), sentOn("green")]).toEqual([red, green]);
  });

  it("transmet la manette et le mode d'intensité", () => {
    app.controlLights.setPan(light.id, 100);
    send({ type: AppMessageType.SetIntensityMode, data: "dynamic" });

    send({
      type: AppMessageType.ControllerUpdate,
      data: { axes: [1, 0, 0, 0], buttons: [0, 0, 0, 0, 0, 0, 0, 0] },
    });

    expect(sentOn("pan")).toBeGreaterThan(100);
    expect(sentOn("dimmer")).toBe(0);
  });

  it("revient au mode d'intensité static", () => {
    send({ type: AppMessageType.SetIntensityMode, data: "dynamic" });

    send({ type: AppMessageType.SetIntensityMode, data: "static" });
    send({
      type: AppMessageType.ControllerUpdate,
      data: { axes: [0, 0, 0, 0], buttons: [0, 0, 0, 0, 0, 0, 0, 0] },
    });

    expect(sentOn("dimmer")).toBe(255);
  });

  it("lance et arrête une animation, par lyre puis par id", () => {
    const start = (): unknown =>
      send({
        type: AppMessageType.StartAnimation,
        data: { animationId: "sweep", lightId: light.id },
      });

    start();
    expect(invoke("get-all-playing-animations")).toEqual(
      new Map([[light.id, expect.objectContaining({ id: "sweep" })]]),
    );
    send({ type: AppMessageType.StopAnimationLightId, data: light.id });
    expect(
      (invoke("get-all-playing-animations") as Map<string, unknown>).size,
    ).toBe(0);

    // Stopping by animation id belongs to the "running" screen, in home mode.
    send({ type: AppMessageType.ForceState, data: "home-state" });
    start();
    send({ type: AppMessageType.StopAnimationAnimationId, data: "sweep" });
    expect(
      (invoke("get-all-playing-animations") as Map<string, unknown>).size,
    ).toBe(0);
  });

  it("va à une position", () => {
    const position = invoke("add-position", "P") as Position;
    invoke("save-position-config", light.id, position.id, {
      pan: 0,
      tilt: 255,
    });

    send({ type: AppMessageType.GoToPosition, data: position.id });

    expect(sentOn("tilt")).toBe(255);
  });
});

describe("frontière de confiance : les commandes invalides", () => {
  beforeEach(() => {
    send({ type: AppMessageType.ForceState, data: "test-state" });
    send({ type: AppMessageType.SelectLight, data: light.id });
  });

  it("une commande invalide ne fait jamais planter le main", () => {
    fc.assert(
      fc.property(fc.anything(), (message) => {
        expect(() => send(message)).not.toThrow();
      }),
    );
  });

  it("un pan qui n'est pas un entier 0–255 n'atteint jamais la lyre", () => {
    const notAByte = fc
      .anything()
      .filter(
        (v) =>
          !(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 255),
      );
    fc.assert(
      fc.property(notAByte, (pan) => {
        send({ type: AppMessageType.SetPan, data: pan });

        expect(sentOn("pan")).toBe(0);
        expect(rejection()).toMatch(/DMX value/);
      }),
    );
  });

  it.each([
    [
      "une couleur en toutes lettres",
      { type: AppMessageType.SetColor, data: "rouge" },
      /Invalid color/,
    ],
    [
      "une couleur trop longue",
      { type: AppMessageType.SetColor, data: "#abcdef1" },
      /Invalid color/,
    ],
    [
      "une couleur précédée d'autre chose",
      { type: AppMessageType.SetColor, data: "x#abc" },
      /Invalid color/,
    ],
    [
      "une couleur d'un seul chiffre",
      { type: AppMessageType.SetColor, data: "#a" },
      /Invalid color/,
    ],
    [
      "une couleur en nombre",
      { type: AppMessageType.SetColor, data: 123 },
      /Invalid color/,
    ],
    [
      "un mode inconnu",
      { type: AppMessageType.ForceState, data: "nulle-part" },
      /Unknown state/,
    ],
    [
      "un mode d'intensité inconnu",
      { type: AppMessageType.SetIntensityMode, data: "fort" },
      /Invalid intensity mode/,
    ],
    [
      "une manette sans axes",
      { type: AppMessageType.ControllerUpdate, data: { buttons: [] } },
      /Invalid number list/,
    ],
    [
      "une manette aux axes non numériques",
      {
        type: AppMessageType.ControllerUpdate,
        data: { axes: [0, "a"], buttons: [0] }, // buttons valid: only the axes are at fault
      },
      /Invalid number list/,
    ],
    [
      "une manette sans boutons",
      { type: AppMessageType.ControllerUpdate, data: { axes: [0] } },
      /Invalid number list/,
    ],
    [
      "une manette aux axes en texte",
      {
        type: AppMessageType.ControllerUpdate,
        data: { axes: "0,0", buttons: [] },
      },
      /Invalid number list/,
    ],
    [
      "une animation sans lyre",
      { type: AppMessageType.StartAnimation, data: { animationId: "sweep" } },
      /Invalid id/,
    ],
    [
      "une lyre en nombre",
      { type: AppMessageType.SelectLight, data: 42 },
      /Invalid id/,
    ],
    [
      "une position vide",
      { type: AppMessageType.GoToPosition, data: "" },
      /Invalid id/,
    ],
    [
      "un type inconnu",
      { type: "set-everything", data: 1 },
      /Unknown app message: "set-everything"/,
    ],
    [
      "un pan dont l'affichage lève une erreur (trouvé par fast-check)",
      { type: AppMessageType.SetPan, data: [{ toString: 0 }] },
      /DMX value/,
    ],
    [
      "un pan qui ne se met pas en JSON",
      { type: AppMessageType.SetPan, data: 10n },
      /DMX value 0–255: bigint/,
    ],
    ["un message vide", null, /Unknown app message/],
    ["un message texte", "set-pan", /Unknown app message/],
  ])("rejette %s, sans rien changer", (_, message, reason) => {
    const before = app.dmx.getChannels();

    send(message);

    expect(rejection()).toMatch(reason);
    expect(app.dmx.getChannels()).toEqual(before);
    expect(app.stateMachine.currentState?.type).toBe("test-state");
  });
});

describe("lyres", () => {
  it("liste et lit les lyres", () => {
    expect(invoke("get-all-lights")).toEqual([light]);
    expect(invoke("get-light-by-id", light.id)).toEqual(light);
  });

  it("nettoie le nom", () => {
    const created = invoke("add-light", {
      name: " B ",
      dmxStart: 17,
      dmxEnd: 32,
    });

    expect(created).toMatchObject({ name: "B" });
  });

  it.each([
    ["sans nom", { dmxStart: 17, dmxEnd: 32 }],
    [
      "au nom de plus de 100 caractères",
      { name: "x".repeat(101), dmxStart: 17, dmxEnd: 32 },
    ],
    ["au début en texte", { name: "B", dmxStart: "17", dmxEnd: 32 }],
    ["à la fin non entière", { name: "B", dmxStart: 17, dmxEnd: 32.5 }],
    ["vide", null],
  ])("refuse une lyre %s", (_, input) => {
    expect(() => invoke("add-light", input)).toThrow(/^Invalid light$/);
  });

  it("accepte un nom de 100 caractères", () => {
    expect(() =>
      invoke("add-light", { name: "x".repeat(100), dmxStart: 17, dmxEnd: 32 }),
    ).not.toThrow();
  });

  it("n'enregistre qu'une lyre valide, quelle que soit l'entrée", () => {
    const field = fc.oneof(
      fc.anything(),
      fc.integer({ min: -2, max: 520 }),
      fc.string(),
    );
    fc.assert(
      fc.property(
        fc.record({ name: field, dmxStart: field, dmxEnd: field }),
        (input) => {
          try {
            invoke("add-light", input);
          } catch {
            // rejected: fine, as long as nothing invalid was stored
          }
          for (const stored of invoke("get-all-lights") as Light[])
            expect(isValidLight(stored)).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("refuse de déplacer une lyre sur sa voisine", () => {
    invoke("add-light", { name: "B", dmxStart: 17, dmxEnd: 32 });

    expect(() =>
      invoke("update-light", light.id, { name: "A", dmxStart: 10, dmxEnd: 25 }),
    ).toThrow(/overlapping/);
  });

  it("refuse un id qui n'est pas un texte", () => {
    expect(() => invoke("get-light-by-id", 42)).toThrow(/Invalid id/);
    expect(() => invoke("get-light-by-id", "")).toThrow(/Invalid id/);
  });
});

describe("base de données au démarrage", () => {
  it("une base neuve reçoit la position neutre et les animations par défaut", () => {
    expect(invoke("get-all-positions")).toMatchObject([{ id: "neutral" }]);
    expect(invoke("get-animation", "sweep")).toMatchObject({ id: "sweep" });
  });

  it("une base existante n'est jamais modifiée (prod)", () => {
    const path = join(mkdtempSync(join(tmpdir(), "dreamlight-")), "db.sqlite");
    openSqliteDatabase(path).close();
    vi.stubEnv("DATABASE_PATH", path);

    compose();

    expect(invoke("get-all-positions")).toEqual([]);
    expect(invoke("get-all-animations")).toEqual([]);
  });
});

describe("positions", () => {
  it("crée une position jamais par défaut, au nom nettoyé", () => {
    const position = invoke("add-position", "  P  ");

    expect(position).toMatchObject({ name: "P", isDefault: false });
    expect(invoke("get-all-positions")).toContainEqual(position);
  });

  it("choisit la position par défaut", () => {
    const position = invoke("add-position", "P") as Position;

    invoke("set-default-position", position.id);

    // Takes the default from the seeded neutral position.
    expect(invoke("get-all-positions")).toMatchObject([
      { id: position.id, isDefault: true },
      { id: "neutral", isDefault: false },
    ]);
  });

  it("liste les positions d'une lyre, réglées ou non", () => {
    const position = invoke("add-position", "P") as Position;

    expect(invoke("get-all-positions-by-light-id", light.id)).toContainEqual(
      expect.objectContaining({ id: position.id, pan: null, tilt: null }),
    );
  });

  it.each([0, 255])("accepte le pan/tilt limite %i", (value) => {
    const position = invoke("add-position", "P") as Position;

    invoke("save-position-config", light.id, position.id, {
      pan: value,
      tilt: value,
    });

    expect(invoke("get-all-positions-by-light-id", light.id)).toContainEqual(
      expect.objectContaining({ id: position.id, pan: value, tilt: value }),
    );
  });

  it("refuse un pan/tilt hors de 0–255 avant la base", () => {
    const position = invoke("add-position", "P") as Position;
    const outside = fc.oneof(fc.integer({ max: -1 }), fc.integer({ min: 256 }));
    fc.assert(
      fc.property(outside, fc.boolean(), (value, onPan) => {
        const config = onPan
          ? { pan: value, tilt: 0 }
          : { pan: 0, tilt: value };
        expect(() =>
          invoke("save-position-config", light.id, position.id, config),
        ).toThrow(/0–255/);
      }),
    );
    expect(invoke("get-all-positions-by-light-id", light.id)).toContainEqual(
      expect.objectContaining({ id: position.id, pan: null }),
    );
  });

  it.each([["   "], [42], ["x".repeat(101)]])(
    "refuse le nom de position %j",
    (name) => {
      expect(() => invoke("add-position", name)).toThrow(/Invalid name/);
    },
  );
});

describe("animations", () => {
  const create = (animation: unknown): string =>
    invoke("create-animation", animation) as string;

  it("create-animation renvoie l'id généré, comme le promet le contrat", () => {
    const id = create({ name: "a", loop: false, steps: [] });

    expect(typeof id).toBe("string");
    expect(invoke("get-animation", id)).toMatchObject({ id, name: "a" });
  });

  it("accepte chaque action à ses limites et ne garde que les champs connus", () => {
    const id = create({
      name: " a ",
      loop: true,
      extra: "y",
      steps: [
        [
          { type: "set-pan", data: 0 },
          { type: "set-tilt", data: 255 },
          { type: "set-dimmer", data: 0 },
          { type: "set-dimmer", data: 1 },
          { type: "wait", data: 0 },
          { type: "go-to-postion", data: "p1" },
        ],
        [
          { type: "set-color", data: { r: 1, g: 2, b: 3 }, extra: "x" },
          { type: "set-color", resetColor: true },
          { type: "set-color", resetColor: "yes" },
        ],
      ],
    });

    expect(invoke("get-animation", id)).toEqual({
      id,
      name: "a",
      loop: true,
      steps: [
        [
          { type: "set-pan", data: 0 },
          { type: "set-tilt", data: 255 },
          { type: "set-dimmer", data: 0 },
          { type: "set-dimmer", data: 1 },
          { type: "wait", data: 0 },
          { type: "go-to-postion", data: "p1" },
        ],
        [
          { type: "set-color", resetColor: false, data: { r: 1, g: 2, b: 3 } },
          { type: "set-color", resetColor: true },
          { type: "set-color", resetColor: false },
        ],
      ],
    });
  });

  it.each([
    [
      "des étapes qui ne sont pas un tableau",
      "oops",
      /Invalid animation steps/,
    ],
    ["une étape qui n'est pas un tableau", [1], /Invalid animation steps/],
    [
      "un gradateur en 0–255 au lieu d'un ratio",
      [[{ type: "set-dimmer", data: 255 }]],
      /Invalid dimmer level/,
    ],
    [
      "un gradateur juste au-dessus de 1",
      [[{ type: "set-dimmer", data: 1.01 }]],
      /Invalid dimmer level/,
    ],
    [
      "un gradateur négatif",
      [[{ type: "set-dimmer", data: -0.1 }]],
      /Invalid dimmer level/,
    ],
    [
      "un gradateur en texte",
      [[{ type: "set-dimmer", data: "0.5" }]],
      /Invalid dimmer level/,
    ],
    ["une attente négative", [[{ type: "wait", data: -1 }]], /Invalid wait/],
    [
      "une attente infinie",
      [[{ type: "wait", data: Infinity }]],
      /Invalid wait/,
    ],
    ["une attente en texte", [[{ type: "wait", data: "10" }]], /Invalid wait/],
    [
      "un bloc « aller à » sans position",
      [[{ type: "go-to-postion", data: "" }]],
      /position/,
    ],
    [
      "un bloc « aller à » vers un nombre",
      [[{ type: "go-to-postion", data: 4 }]],
      /position/,
    ],
    ["un pan hors de 0–255", [[{ type: "set-pan", data: 300 }]], /DMX value/],
    ["un tilt négatif", [[{ type: "set-tilt", data: -1 }]], /DMX value/],
    [
      "une couleur hors de 0–255",
      [[{ type: "set-color", data: { r: 300, g: 0, b: 0 } }]],
      /DMX value/,
    ],
    [
      "une action inconnue",
      [[{ type: "explode" }]],
      /Unknown animation action: "explode"/,
    ],
  ])("refuse une animation avec %s", (_, steps, reason) => {
    const count = (): number => (invoke("get-all-animations") as []).length;
    const before = count();

    expect(() => create({ name: "a", loop: true, steps })).toThrow(reason);
    expect(count()).toBe(before);
  });

  it.each([
    ["sans nom", { name: "", loop: true, steps: [] }],
    ["à la boucle non booléenne", { name: "a", loop: "yes", steps: [] }],
    ["vide", null],
  ])("refuse une animation %s", (_, animation) => {
    expect(() => create(animation)).toThrow(/^Invalid animation$/);
  });

  it("enregistre une animation modifiée", () => {
    const id = create({ name: "a", loop: true, steps: [] });

    invoke("save-animation", { id, name: "b", loop: false, steps: [] });

    expect(invoke("get-animation", id)).toMatchObject({
      name: "b",
      loop: false,
    });
  });

  it("refuse d'enregistrer une animation sans id", () => {
    expect(() =>
      invoke("save-animation", { name: "b", loop: false, steps: [] }),
    ).toThrow(/Invalid id/);
  });

  it("supprime une animation", () => {
    const id = create({ name: "a", loop: true, steps: [] });

    invoke("delete-animation", id);

    expect(() => invoke("get-animation", id)).toThrow(/not found/);
  });
});
