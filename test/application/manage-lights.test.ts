import { describe, expect, it } from "vitest";
import { aLight, sent, setup } from "../support";

describe("ManageLights", () => {
  it("crée une lyre sur des canaux libres", () => {
    const { manageLights } = setup();

    const light = manageLights.create(aLight({ name: "Jardin" }));

    expect(manageLights.list()).toEqual([light]);
  });

  it("accepte une lyre collée à sa voisine", () => {
    const { manageLights } = setup();
    manageLights.create(aLight({ dmxStart: 1 }));

    manageLights.create(aLight({ dmxStart: 17 }));

    expect(manageLights.list()).toHaveLength(2);
  });

  it("refuse une lyre qui chevauche une autre", () => {
    const { manageLights } = setup();
    manageLights.create(aLight({ dmxStart: 1 }));

    expect(() => manageLights.create(aLight({ dmxStart: 16 }))).toThrow(
      /overlapping/,
    );
    expect(manageLights.list()).toHaveLength(1);
  });

  it("refuse une lyre invalide", () => {
    const { manageLights } = setup();

    expect(() => manageLights.create(aLight({ name: "" }))).toThrow(/Invalid/);
  });

  it("modifie une lyre sans la déplacer (elle ne se chevauche pas elle-même)", () => {
    const { manageLights } = setup();
    const light = manageLights.create(aLight());

    manageLights.update({ ...light, name: "Cour" });

    expect(manageLights.getById(light.id).name).toBe("Cour");
  });

  it("refuse de déplacer une lyre sur les canaux de sa voisine", () => {
    const { manageLights } = setup();
    manageLights.create(aLight({ dmxStart: 1 }));
    const second = manageLights.create(aLight({ dmxStart: 17 }));

    expect(() =>
      manageLights.update({ ...second, dmxStart: 10, dmxEnd: 25 }),
    ).toThrow(/overlapping/);
    expect(manageLights.getById(second.id).dmxStart).toBe(17);
  });

  it("refuse une modification invalide", () => {
    const { manageLights } = setup();
    const light = manageLights.create(aLight());

    expect(() => manageLights.update({ ...light, dmxEnd: 600 })).toThrow(
      /Invalid/,
    );
  });

  it("prépare une nouvelle lyre : vitesse lissée et gradateur au maximum", () => {
    const { manageLights, dmx } = setup();

    const light = manageLights.create(aLight({ dmxStart: 33 }));

    expect(sent(dmx, light, "speed")).toBe(50);
    expect(sent(dmx, light, "dimmer")).toBe(255);
  });

  it("enregistre une lyre plus étroite que la fixture, sans la préparer", () => {
    const { manageLights, dmx } = setup();

    const light = manageLights.create(aLight({ dmxStart: 1, dmxEnd: 3 }));

    expect(manageLights.getById(light.id).dmxEnd).toBe(3);
    expect(dmx.written.size).toBe(0);
  });

  it("un renommage ne remonte pas un gradateur baissé", () => {
    const { manageLights, controlLights, dmx } = setup();
    const light = manageLights.create(aLight());
    controlLights.setDimmer(light.id, 0);

    manageLights.update({ ...light, name: "Cour" });

    expect(sent(dmx, light, "dimmer")).toBe(0);
  });

  it("déplacer une lyre prépare ses nouveaux canaux", () => {
    const { manageLights, dmx } = setup();
    const light = manageLights.create(aLight());
    const moved = { ...light, ...aLight({ dmxStart: 100 }) };

    manageLights.update(moved);

    expect(sent(dmx, moved, "speed")).toBe(50);
  });

  it("décaler seulement le début prépare la lyre", () => {
    const { manageLights, dmx } = setup();
    const light = manageLights.create(aLight());
    const moved = { ...light, dmxStart: 2 };

    manageLights.update(moved);

    expect(sent(dmx, moved, "speed")).toBe(50);
  });

  it("élargir une lyre trop étroite la prépare", () => {
    const { manageLights, dmx } = setup();
    const narrow = manageLights.create(aLight({ dmxStart: 1, dmxEnd: 3 }));
    const widened = { ...narrow, dmxEnd: 16 };

    manageLights.update(widened);

    expect(sent(dmx, widened, "dimmer")).toBe(255);
  });

  it("supprime une lyre", () => {
    const { manageLights } = setup();
    const light = manageLights.create(aLight());

    manageLights.delete(light.id);

    expect(manageLights.list()).toEqual([]);
  });
});
