import { describe, expect, it } from "vitest";
import {
  CHANNEL,
  CHANNEL_LABELS,
  FIXTURE_CHANNELS,
} from "../../src/shared/dmx";

describe("description de la lyre (Hero Wash 715, mode 16 canaux)", () => {
  it("occupe 16 canaux", () => {
    expect(FIXTURE_CHANNELS).toBe(16);
  });

  it("chaque libellé est rangé sous l'offset de son canal", () => {
    const labelOf = (offset: number): string => CHANNEL_LABELS[offset];

    expect({
      pan: labelOf(CHANNEL.pan),
      panFine: labelOf(CHANNEL.panFine),
      tilt: labelOf(CHANNEL.tilt),
      tiltFine: labelOf(CHANNEL.tiltFine),
      speed: labelOf(CHANNEL.speed),
      dimmer: labelOf(CHANNEL.dimmer),
      shutter: labelOf(CHANNEL.shutter),
      red: labelOf(CHANNEL.red),
      green: labelOf(CHANNEL.green),
      blue: labelOf(CHANNEL.blue),
      white: labelOf(CHANNEL.white),
      amber: labelOf(CHANNEL.amber),
      uv: labelOf(CHANNEL.uv),
      colorTemperature: labelOf(CHANNEL.colorTemperature),
      colorMacro: labelOf(CHANNEL.colorMacro),
      program: labelOf(CHANNEL.program),
    }).toEqual({
      pan: "Pan",
      panFine: "Pan fin",
      tilt: "Tilt",
      tiltFine: "Tilt fin",
      speed: "Vitesse pan/tilt",
      dimmer: "Dimmer",
      shutter: "Strobe",
      red: "Rouge",
      green: "Vert",
      blue: "Bleu",
      white: "Blanc",
      amber: "Ambre",
      uv: "UV",
      colorTemperature: "Température de couleur",
      colorMacro: "Macro couleur",
      program: "Programmes",
    });
  });
});
