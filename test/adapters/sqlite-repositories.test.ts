import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { aLight, setup } from "../support";
import { isValidLight } from "../../src/shared/lights";
import { Action, ActionType } from "../../src/shared/types/animations";
import { DatabaseSync } from "node:sqlite";
import { seedDefaults } from "../../src/main/adapters/database/sqlite-database";

/** Pan/tilt rows left in light_positions: read directly, the LEFT JOIN queries would show null either way. */
const configRows = (db: DatabaseSync): number =>
  (
    db.prepare("SELECT COUNT(*) AS n FROM light_positions").get() as {
      n: number;
    }
  ).n;

describe("SqliteLightRepository", () => {
  it("rend les lyres dans l'ordre de création", () => {
    const { lightRepository } = setup();
    const a = lightRepository.create(aLight({ name: "A", dmxStart: 17 }));
    const b = lightRepository.create(aLight({ name: "B", dmxStart: 1 }));

    expect(lightRepository.findAll()).toEqual([a, b]);
  });

  it("getById lève une erreur pour une lyre absente", () => {
    const { lightRepository } = setup();

    expect(() => lightRepository.getById("absente")).toThrow(
      "Light not found: absente",
    );
  });

  it("update lève une erreur pour une lyre absente", () => {
    const { lightRepository } = setup();

    expect(() =>
      lightRepository.update({ id: "absente", ...aLight() }),
    ).toThrow(/not found/);
  });

  it("la base accepte une plage DMX exactement quand isValidLight l'accepte", () => {
    const channel = fc.integer({ min: -3, max: 515 });
    fc.assert(
      fc.property(channel, channel, (dmxStart, dmxEnd) => {
        const { lightRepository } = setup();
        const input = aLight({ dmxStart, dmxEnd });
        let accepted = true;
        try {
          lightRepository.create(input);
        } catch {
          accepted = false;
        }
        expect(accepted).toBe(isValidLight(input));
      }),
      { numRuns: 200 },
    );
  });

  it("supprimer une lyre supprime ses réglages de position (ON DELETE CASCADE)", () => {
    const { db, lightRepository, positionRepository } = setup();
    const light = lightRepository.create(aLight());
    const position = positionRepository.create({ name: "P", isDefault: false });
    positionRepository.saveConfig(light.id, position.id, { pan: 1, tilt: 2 });

    lightRepository.delete(light.id);

    expect(configRows(db)).toBe(0);
  });
});

describe("SqlitePositionRepository", () => {
  it("créer une nouvelle position par défaut retire le défaut à l'ancienne", () => {
    const { positionRepository } = setup();
    const a = positionRepository.create({ name: "A", isDefault: true });
    const b = positionRepository.create({ name: "B", isDefault: true });

    expect(
      positionRepository.findAll().map((p) => [p.id, p.isDefault]),
    ).toEqual([
      [b.id, true],
      [a.id, false],
    ]);
  });

  it("créer ou modifier une position ordinaire garde le défaut existant", () => {
    const { positionRepository } = setup();
    const a = positionRepository.create({ name: "A", isDefault: true });
    const b = positionRepository.create({ name: "B", isDefault: false });

    positionRepository.update({ ...b, name: "B2" });

    expect(positionRepository.findById(a.id)?.isDefault).toBe(true);
  });

  it("findForLight ne trouve pas une position inconnue", () => {
    const { lightRepository, positionRepository } = setup();
    const light = lightRepository.create(aLight());

    expect(
      positionRepository.findForLight(light.id, "inconnue"),
    ).toBeUndefined();
  });

  it("un update raté n'efface pas l'ancien défaut (rollback)", () => {
    const { positionRepository } = setup();
    const a = positionRepository.create({ name: "A", isDefault: true });

    expect(() =>
      positionRepository.update({ id: "absente", name: "X", isDefault: true }),
    ).toThrow(/not found/);
    expect(positionRepository.findById(a.id)?.isDefault).toBe(true);
  });

  it("refuse un pan hors de 0–255 (contrainte CHECK)", () => {
    const { lightRepository, positionRepository } = setup();
    const light = lightRepository.create(aLight());
    const position = positionRepository.create({ name: "P", isDefault: false });

    expect(() =>
      positionRepository.saveConfig(light.id, position.id, {
        pan: 256,
        tilt: 0,
      }),
    ).toThrow();
  });

  it("supprimer une position supprime ses réglages", () => {
    const { db, lightRepository, positionRepository } = setup();
    const light = lightRepository.create(aLight());
    const position = positionRepository.create({ name: "P", isDefault: false });
    positionRepository.saveConfig(light.id, position.id, { pan: 1, tilt: 2 });

    positionRepository.delete(position.id);

    expect(configRows(db)).toBe(0);
  });

  it("rend isDefault en booléen, pas en 0/1", () => {
    const { positionRepository } = setup();
    const position = positionRepository.create({ name: "P", isDefault: false });

    expect(positionRepository.findById(position.id)?.isDefault).toBe(false);
  });
});

const byte = fc.integer({ min: 0, max: 255 });
const action: fc.Arbitrary<Action> = fc.oneof(
  byte.map((data): Action => ({ type: ActionType.SetPan, data })),
  byte.map((data): Action => ({ type: ActionType.SetTilt, data })),
  fc
    .double({ min: 0, max: 1, noNaN: true })
    .map((data): Action => ({ type: ActionType.SetDimmer, data })),
  fc.nat(60_000).map((data): Action => ({ type: ActionType.Wait, data })),
  fc.uuid().map((data): Action => ({ type: ActionType.GoToPosition, data })),
  fc.record({ r: byte, g: byte, b: byte }).map((data): Action => ({
    type: ActionType.SetColor,
    resetColor: false,
    data,
  })),
);

describe("SqliteAnimationRepository", () => {
  it("create puis findById rend la même animation, pour toutes les étapes possibles", () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.boolean(),
        fc.array(fc.array(action, { maxLength: 4 }), { maxLength: 6 }),
        (name, loop, steps) => {
          const { animationRepository } = setup();

          const created = animationRepository.create({ name, loop, steps });

          expect(animationRepository.findById(created.id)).toEqual(created);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("update lève une erreur pour une animation absente", () => {
    const { animationRepository } = setup();

    expect(() =>
      animationRepository.update({
        id: "absente",
        name: "x",
        loop: true,
        steps: [],
      }),
    ).toThrow(/not found/);
  });

  it("findAll rend les animations dans l'ordre de création, delete les retire", () => {
    const { animationRepository } = setup();
    const a = animationRepository.create({ name: "a", loop: true, steps: [] });
    const b = animationRepository.create({ name: "b", loop: false, steps: [] });

    animationRepository.delete(a.id);

    expect(animationRepository.findAll()).toEqual([b]);
  });
});

describe("seedDefaults", () => {
  it("crée la position neutre par défaut et les animations à id fixe", () => {
    const { db, positionRepository, animationRepository } = setup();

    seedDefaults(db);

    expect(positionRepository.findAll()).toEqual([
      { id: "neutral", name: "Neutre", isDefault: true },
    ]);
    expect(animationRepository.findById("sweep")).toMatchObject({
      name: "Balayage",
      loop: true,
    });
    expect(animationRepository.findAll().map((a) => a.id)).toEqual([
      "blinking",
      "rainbow",
      "sweep",
    ]);
  });
});
