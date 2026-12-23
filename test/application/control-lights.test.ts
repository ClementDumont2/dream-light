import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { Core, aLight, sent, setup } from "../support";
import Light from "../../src/shared/types/lights";
import { FIXTURE_CHANNELS } from "../../src/shared/dmx";

/** One light at `dmxStart`, created through the use case. */
function withLight(dmxStart = 1): Core & { light: Light } {
  const s = setup();
  const light = s.manageLights.create(aLight({ dmxStart }));
  return { ...s, light };
}

const byte = fc.integer({ min: 0, max: 255 });

describe("ControlLights", () => {
  it("envoie le pan et le tilt sur les canaux de la lyre", () => {
    const { controlLights, dmx, light } = withLight(17);

    controlLights.setPan(light.id, 30);
    controlLights.setTilt(light.id, 200);

    expect(sent(dmx, light, "pan")).toBe(30);
    expect(sent(dmx, light, "tilt")).toBe(200);
    expect(dmx.getChannels()[17 - 1]).toBe(30);
  });

  it("traduit un gradateur en ratio vers 0–255", () => {
    const { controlLights, dmx, light } = withLight();

    controlLights.setDimmer(light.id, 0.5);

    expect(sent(dmx, light, "dimmer")).toBe(128);
  });

  it("envoie la couleur sur rouge, vert et bleu", () => {
    const { controlLights, dmx, light } = withLight();

    controlLights.setColor(light.id, { r: 10, g: 20, b: 30 });

    expect([
      sent(dmx, light, "red"),
      sent(dmx, light, "green"),
      sent(dmx, light, "blue"),
    ]).toEqual([10, 20, 30]);
  });

  it("allume le gradateur quand on demande une couleur sur une lyre éteinte", () => {
    const { controlLights, dmx, light } = withLight();
    controlLights.setDimmer(light.id, 0);

    controlLights.setColor(light.id, { r: 255, g: 0, b: 0 });

    expect(sent(dmx, light, "dimmer")).toBe(255);
  });

  it("ne touche pas un gradateur déjà allumé", () => {
    const { controlLights, dmx, light } = withLight();
    controlLights.setDimmer(light.id, 0.2);

    controlLights.setColor(light.id, { r: 255, g: 0, b: 0 });

    expect(sent(dmx, light, "dimmer")).toBe(51);
  });

  it("resetColor éteint la couleur et le gradateur", () => {
    const { controlLights, dmx, light } = withLight();
    controlLights.setColor(light.id, { r: 255, g: 255, b: 255 });

    controlLights.resetColor(light.id);

    expect(sent(dmx, light, "red")).toBe(0);
    expect(sent(dmx, light, "dimmer")).toBe(0);
  });

  it("va à la position enregistrée pour cette lyre", () => {
    const { controlLights, managePositions, dmx, light } = withLight();
    const position = managePositions.create({
      name: "Joueur 1",
      isDefault: false,
    });
    managePositions.saveConfigForLight(light.id, position.id, {
      pan: 12,
      tilt: 34,
    });

    controlLights.goToPosition(light.id, position.id);

    expect(sent(dmx, light, "pan")).toBe(12);
    expect(sent(dmx, light, "tilt")).toBe(34);
  });

  it("refuse une position non réglée pour cette lyre, même si une autre l'a", () => {
    const { controlLights, managePositions, manageLights, light } = withLight();
    const other = manageLights.create(aLight({ dmxStart: 17 }));
    const position = managePositions.create({
      name: "Joueur 1",
      isDefault: false,
    });
    managePositions.saveConfigForLight(other.id, position.id, {
      pan: 1,
      tilt: 1,
    });

    expect(() => controlLights.goToPosition(light.id, position.id)).toThrow(
      /Undefined position/,
    );
  });

  it("refuse une position inconnue", () => {
    const { controlLights, light } = withLight();

    expect(() => controlLights.goToPosition(light.id, "inconnue")).toThrow(
      /Undefined position/,
    );
  });

  it("refuse d'écrire au-delà de la lyre (sinon on écrit chez la voisine)", () => {
    const { lightRepository, controlLights, dmx } = setup();
    // 5 channels: the dimmer (offset 5) would land on the next light.
    const narrow = lightRepository.create(aLight({ dmxStart: 1, dmxEnd: 5 }));

    expect(() => controlLights.setDimmer(narrow.id, 1)).toThrow(/boundaries/);
    expect(dmx.updates).toEqual([]);
  });

  it("écrit sur le dernier canal de la lyre", () => {
    const { lightRepository, controlLights, dmx } = setup();
    // 6 channels: the dimmer (offset 5) is the last one.
    const light = lightRepository.create(aLight({ dmxStart: 1, dmxEnd: 6 }));

    controlLights.setDimmer(light.id, 1);

    expect(sent(dmx, light, "dimmer")).toBe(255);
  });

  it("lève une erreur pour une lyre inconnue", () => {
    const { controlLights } = setup();

    expect(() => controlLights.setPan("inconnue", 1)).toThrow(
      /Light not found/,
    );
  });

  it("goToPosition accepte tout pan/tilt de 0 à 255", () => {
    fc.assert(
      fc.property(byte, byte, (pan, tilt) => {
        const { controlLights, managePositions, dmx, light } = withLight();
        const position = managePositions.create({
          name: "P",
          isDefault: false,
        });
        managePositions.saveConfigForLight(light.id, position.id, {
          pan,
          tilt,
        });

        controlLights.goToPosition(light.id, position.id);

        expect(controlLights.getCurrentPanAndTilt(light.id)).toEqual({
          pan,
          tilt,
        });
        expect(sent(dmx, light, "pan")).toBe(pan);
      }),
      { numRuns: 50 },
    );
  });

  it("n'écrit jamais hors des canaux de la lyre, quelle que soit la commande", () => {
    const command = fc.oneof(
      byte.map((v) => ["pan", v] as const),
      byte.map((v) => ["tilt", v] as const),
      fc
        .double({ min: 0, max: 1, noNaN: true })
        .map((v) => ["dimmer", v] as const),
      fc.tuple(byte, byte, byte).map((c) => ["color", c] as const),
      fc.constant(["reset", 0] as const),
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 512 - FIXTURE_CHANNELS + 1 }),
        fc.array(command, { minLength: 1, maxLength: 10 }),
        (dmxStart, commands) => {
          const { controlLights, dmx, light } = withLight(dmxStart);
          for (const [kind, value] of commands) {
            if (kind === "pan") controlLights.setPan(light.id, value);
            if (kind === "tilt") controlLights.setTilt(light.id, value);
            if (kind === "dimmer") controlLights.setDimmer(light.id, value);
            if (kind === "color")
              controlLights.setColor(light.id, {
                r: value[0],
                g: value[1],
                b: value[2],
              });
            if (kind === "reset") controlLights.resetColor(light.id);
          }
          for (const channel of dmx.written) {
            expect(channel).toBeGreaterThanOrEqual(light.dmxStart);
            expect(channel).toBeLessThanOrEqual(light.dmxEnd);
          }
        },
      ),
      { numRuns: 50 },
    );
  });

  it("donne l'état DMX courant", () => {
    const { controlLights, dmx, light } = withLight();
    controlLights.setPan(light.id, 7);

    expect(controlLights.getDmxState()).toEqual({
      connected: false,
      channels: dmx.getChannels(),
    });
  });

  it("prepareAll prépare toutes les lyres, même si l'une est trop étroite", () => {
    const { lightRepository, controlLights, dmx } = setup();
    lightRepository.create(aLight({ dmxStart: 1, dmxEnd: 3 }));
    const normal = lightRepository.create(aLight({ dmxStart: 17 }));

    controlLights.prepareAll();

    expect(sent(dmx, normal, "speed")).toBe(50);
    expect(sent(dmx, normal, "dimmer")).toBe(255);
  });

  it("turnOffAll éteint toutes les lyres sans les bouger", () => {
    const { manageLights, controlLights, dmx } = setup();
    const a = manageLights.create(aLight({ dmxStart: 1 }));
    const b = manageLights.create(aLight({ dmxStart: 17 }));
    controlLights.setPan(a.id, 90);

    controlLights.turnOffAll();

    expect(sent(dmx, a, "dimmer")).toBe(0);
    expect(sent(dmx, b, "dimmer")).toBe(0);
    expect(sent(dmx, a, "pan")).toBe(90);
  });
});
