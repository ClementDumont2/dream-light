import { describe, expect, it } from "vitest";
import { setup } from "../support";
import { ActionType } from "../../src/shared/types/animations";

const anAnimation = {
  name: "Vague",
  loop: true,
  steps: [[{ type: ActionType.SetPan, data: 10 } as const]],
};

describe("ManageAnimations", () => {
  it("liste les animations enregistrées", () => {
    const { manageAnimations } = setup();
    const created = manageAnimations.create(anAnimation);

    expect(manageAnimations.list()).toEqual([created]);
  });

  it("trouve une animation enregistrée", () => {
    const { manageAnimations } = setup();
    const created = manageAnimations.create(anAnimation);

    expect(manageAnimations.getById(created.id)).toEqual(created);
  });

  it("refuse une animation inconnue", () => {
    const { manageAnimations } = setup();

    expect(() => manageAnimations.getById("inconnue")).toThrow(
      "Animation not found: inconnue",
    );
  });

  it("modifie une animation", () => {
    const { manageAnimations } = setup();
    const created = manageAnimations.create(anAnimation);

    manageAnimations.update({ ...created, name: "Houle", loop: false });

    expect(manageAnimations.getById(created.id)).toMatchObject({
      name: "Houle",
      loop: false,
    });
  });

  it("refuse de modifier une animation absente", () => {
    const { manageAnimations } = setup();

    expect(() =>
      manageAnimations.update({ ...anAnimation, id: "absente" }),
    ).toThrow(/not found/);
  });

  it("supprime une animation", () => {
    const { manageAnimations } = setup();
    const created = manageAnimations.create(anAnimation);

    manageAnimations.delete(created.id);

    expect(() => manageAnimations.getById(created.id)).toThrow(/not found/);
  });
});
