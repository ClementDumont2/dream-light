import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  isValidLight,
  nextFreeChannel,
  overlapping,
} from "../../src/shared/lights";
import Light from "../../src/shared/types/lights";
import { aLight } from "../support";

const light = (id: string, dmxStart: number, dmxEnd: number): Light => ({
  id,
  name: id,
  dmxStart,
  dmxEnd,
});

// Any DMX range, valid or not, around the 1–512 bounds.
const range = fc
  .tuple(fc.integer({ min: -5, max: 520 }), fc.integer({ min: -5, max: 520 }))
  .map(([a, b]) => ({ dmxStart: Math.min(a, b), dmxEnd: Math.max(a, b) }));

describe("isValidLight", () => {
  it("accepte une lyre de 16 canaux sur 1–16", () => {
    expect(isValidLight(aLight())).toBe(true);
  });

  it.each([
    ["un nom vide", aLight({ name: "  " })],
    ["un canal 0", aLight({ dmxStart: 0, dmxEnd: 15 })],
    ["un canal au-delà de 512", aLight({ dmxStart: 500, dmxEnd: 513 })],
    ["une fin avant le début", aLight({ dmxStart: 20, dmxEnd: 10 })],
    ["un canal non entier", aLight({ dmxStart: 1.5, dmxEnd: 16 })],
  ])("refuse %s", (_, input) => {
    expect(isValidLight(input)).toBe(false);
  });

  it("accepte une lyre d'un seul canal", () => {
    expect(isValidLight(aLight({ dmxStart: 5, dmxEnd: 5 }))).toBe(true);
  });

  it("accepte les bornes exactes 1 et 512", () => {
    expect(isValidLight(aLight({ dmxStart: 1, dmxEnd: 512 }))).toBe(true);
  });
});

describe("overlapping", () => {
  it("deux lyres côte à côte ne se chevauchent pas", () => {
    expect(overlapping([light("a", 1, 16)], aLight({ dmxStart: 17 }))).toEqual(
      [],
    );
  });

  it("un canal en commun suffit à chevaucher", () => {
    expect(
      overlapping([light("a", 1, 16)], aLight({ dmxStart: 16 })),
    ).toHaveLength(1);
  });

  it("ignore la lyre en cours de modification", () => {
    expect(overlapping([light("a", 1, 16)], aLight(), "a")).toEqual([]);
  });

  it("est symétrique : A chevauche B ⇔ B chevauche A", () => {
    fc.assert(
      fc.property(range, range, (a, b) => {
        const aOverB = overlapping([light("a", a.dmxStart, a.dmxEnd)], {
          name: "b",
          ...b,
        });
        const bOverA = overlapping([light("b", b.dmxStart, b.dmxEnd)], {
          name: "a",
          ...a,
        });
        expect(aOverB.length).toBe(bOverA.length);
      }),
    );
  });
});

describe("nextFreeChannel", () => {
  it("vaut 1 sans lyre", () => {
    expect(nextFreeChannel([])).toBe(1);
  });

  it("suit la dernière lyre", () => {
    expect(nextFreeChannel([light("a", 1, 16), light("b", 40, 55)])).toBe(56);
  });

  it("ne dépasse jamais 512", () => {
    expect(nextFreeChannel([light("a", 497, 512)])).toBe(512);
  });

  it("ne tombe jamais dans une lyre existante tant qu'il reste de la place", () => {
    const lights = fc.array(
      fc
        .tuple(
          fc.integer({ min: 1, max: 511 }),
          fc.integer({ min: 0, max: 30 }),
        )
        .map(([start, span]) =>
          light(`l${start}`, start, Math.min(511, start + span)),
        ),
    );
    fc.assert(
      fc.property(lights, (existing) => {
        const next = nextFreeChannel(existing);
        expect(
          overlapping(existing, aLight({ dmxStart: next, dmxEnd: next })),
        ).toEqual([]);
      }),
    );
  });
});
