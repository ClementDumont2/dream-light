import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { hexToRgb, rgbToHex } from "../../src/shared/color";

describe("rgbToHex", () => {
  it("écrit #rrggbb sur deux chiffres par composante", () => {
    expect(rgbToHex({ r: 255, g: 8, b: 0 })).toBe("#ff0800");
  });
});

describe("hexToRgb", () => {
  it("lit une couleur #rrggbb", () => {
    expect(hexToRgb("#ff8000")).toEqual({ r: 255, g: 128, b: 0 });
  });

  it("lit la forme courte #rgb", () => {
    expect(hexToRgb("#0f8")).toEqual({ r: 0, g: 255, b: 136 });
  });

  it("accepte l'absence de #", () => {
    expect(hexToRgb("0000ff")).toEqual({ r: 0, g: 0, b: 255 });
  });

  it("renvoie du noir sur une longueur invalide", () => {
    expect(hexToRgb("#12345")).toEqual({ r: 0, g: 0, b: 0 });
  });

  it("est l'inverse de rgbToHex pour toute couleur", () => {
    const byte = fc.integer({ min: 0, max: 255 });
    fc.assert(
      fc.property(byte, byte, byte, (r, g, b) => {
        expect(hexToRgb(rgbToHex({ r, g, b }))).toEqual({ r, g, b });
      }),
    );
  });
});
