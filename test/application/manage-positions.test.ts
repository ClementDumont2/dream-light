import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { aLight, setup } from "../support";

describe("ManagePositions", () => {
  it("crée une position au nom nettoyé", () => {
    const { managePositions } = setup();

    managePositions.create({ name: "  Joueur 1  ", isDefault: false });

    expect(managePositions.list().map((p) => p.name)).toEqual(["Joueur 1"]);
  });

  it("refuse un nom vide avec un message lisible", () => {
    const { managePositions } = setup();

    expect(() =>
      managePositions.create({ name: " ", isDefault: false }),
    ).toThrow("Le nom de la position est obligatoire.");
  });

  it("refuse un nom déjà pris, sans laisser passer l'erreur SQLite", () => {
    const { managePositions } = setup();
    managePositions.create({ name: "Joueur 1", isDefault: false });

    expect(() =>
      managePositions.create({ name: "Joueur 1 ", isDefault: false }),
    ).toThrow("« Joueur 1 » existe déjà.");
  });

  it("garde son propre nom lors d'une modification", () => {
    const { managePositions } = setup();
    const position = managePositions.create({
      name: "Joueur 1",
      isDefault: false,
    });

    managePositions.update({ ...position, name: "Joueur 1" });

    expect(managePositions.list()).toMatchObject([{ name: "Joueur 1" }]);
  });

  it("refuse de renommer vers le nom d'une autre position", () => {
    const { managePositions } = setup();
    managePositions.create({ name: "A", isDefault: false });
    const b = managePositions.create({ name: "B", isDefault: false });

    expect(() => managePositions.update({ ...b, name: "A" })).toThrow(
      /existe déjà/,
    );
  });

  it("liste la position par défaut en premier", () => {
    const { managePositions } = setup();
    managePositions.create({ name: "A", isDefault: false });
    const b = managePositions.create({ name: "B", isDefault: false });

    managePositions.setDefaultPosition(b.id);

    expect(managePositions.list().map((p) => [p.name, p.isDefault])).toEqual([
      ["B", true],
      ["A", false],
    ]);
  });

  it("refuse de mettre par défaut une position inconnue", () => {
    const { managePositions } = setup();

    expect(() => managePositions.setDefaultPosition("inconnue")).toThrow(
      "Can't set empty position to default",
    );
  });

  it("garde toujours une seule position par défaut : la dernière choisie", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 2 }), {
          minLength: 1,
          maxLength: 10,
        }),
        (choices) => {
          const { managePositions } = setup();
          const positions = ["A", "B", "C"].map((name) =>
            managePositions.create({ name, isDefault: false }),
          );

          for (const i of choices)
            managePositions.setDefaultPosition(positions[i].id);

          const defaults = managePositions.list().filter((p) => p.isDefault);
          expect(defaults.map((p) => p.id)).toEqual([
            positions[choices.at(-1)!].id,
          ]);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("enregistre le pan/tilt d'une lyre, la seconde valeur remplace la première", () => {
    const { managePositions, manageLights } = setup();
    const light = manageLights.create(aLight());
    const position = managePositions.create({ name: "P", isDefault: false });

    managePositions.saveConfigForLight(light.id, position.id, {
      pan: 1,
      tilt: 2,
    });
    managePositions.saveConfigForLight(light.id, position.id, {
      pan: 3,
      tilt: 4,
    });

    expect(managePositions.listByLightId(light.id)).toContainEqual(
      expect.objectContaining({ id: position.id, pan: 3, tilt: 4 }),
    );
  });

  it("liste une position non réglée pour la lyre avec pan/tilt à null", () => {
    const { managePositions, manageLights } = setup();
    const light = manageLights.create(aLight());
    managePositions.create({ name: "P", isDefault: false });

    expect(managePositions.listByLightId(light.id)).toMatchObject([
      { name: "P", pan: null, tilt: null },
    ]);
  });

  it("supprime une position", () => {
    const { managePositions } = setup();
    const position = managePositions.create({ name: "P", isDefault: false });

    managePositions.delete(position.id);

    expect(managePositions.list()).toEqual([]);
  });
});
