import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import Controller from "../../src/main/domain/controller";
import { ControllerInputs } from "../../src/shared/messages";

const stick = (axes: number[], trigger = 0): ControllerInputs => ({
  axes,
  buttons: [0, 0, 0, 0, 0, 0, 0, trigger],
});
const RELEASED = stick([0, 0, 0, 0]);

/**
 * Holds `inputs` for `seconds`, the light following the output like the DMX would.
 * 50 ms frames, like the renderer's polling, and shorter than the 0.1 s cap on a frame.
 */
function hold(
  controller: Controller,
  inputs: ControllerInputs,
  seconds: number,
  start = { pan: 100, tilt: 100 },
): { pan: number; tilt: number } {
  let current = start;
  controller.process(RELEASED, current, 0); // first frame: sets the clock
  for (let t = 50; t <= seconds * 1000; t += 50) {
    const out = controller.process(inputs, current, t);
    current = { pan: out.pan ?? current.pan, tilt: out.tilt ?? current.tilt };
  }
  return current;
}

describe("Controller (manette → pan/tilt)", () => {
  it("le stick gauche poussé à fond pendant 1 s avance le pan de coarseSpeed", () => {
    const controller = new Controller();
    expect(hold(controller, stick([1, 0, 0, 0]), 1).pan).toBe(
      100 + controller.coarseSpeed,
    );
  });

  it("le stick droit (réglage fin) avance de fineSpeed par seconde", () => {
    const controller = new Controller();
    expect(hold(controller, stick([0, 0, 1, 0]), 1).pan).toBe(
      100 + controller.fineSpeed,
    );
  });

  it("stick à mi-course : vitesse quadratique, 4 fois plus lent qu'à fond", () => {
    const controller = new Controller();
    // (0.56 - deadzone) / (1 - deadzone) = 0.5 of the travel → 0.25 of the speed.
    expect(hold(controller, stick([0.56, 0, 0, 0]), 1).pan).toBe(
      100 + controller.coarseSpeed / 4,
    );
  });

  it("un stick à peine poussé finit par bouger la lyre (pas d'arrondi à 0)", () => {
    expect(
      hold(new Controller(), stick([0, -0.2, 0, 0]), 5).tilt,
    ).toBeGreaterThan(100);
  });

  it("après une pause, une seule image ne fait pas sauter la lyre", () => {
    const controller = new Controller();
    controller.process(RELEASED, { pan: 100, tilt: 100 }, 0);

    const out = controller.process(
      stick([1, 0, 0, 0]),
      { pan: 100, tilt: 100 },
      5000,
    );

    expect(out.pan).toBe(100 + controller.coarseSpeed * 0.1);
  });

  it("tenir le stick dans la zone morte pendant 10 s ne bouge rien", () => {
    const controller = new Controller();
    const inside = controller.deadzone / 2;
    expect(
      hold(controller, stick([inside, inside, inside, inside]), 10),
    ).toEqual({
      pan: 100,
      tilt: 100,
    });
  });

  it("pousser le stick vers le haut monte le tilt", () => {
    expect(
      hold(new Controller(), stick([0, -1, 0, 0]), 1).tilt,
    ).toBeGreaterThan(100);
  });

  it("atteint les bornes 0 et 255", () => {
    expect(hold(new Controller(), stick([-1, -1, 0, 0]), 10)).toEqual({
      pan: 0,
      tilt: 255,
    });
  });

  it("repart de la position courante si la lyre a été bougée ailleurs", () => {
    const controller = new Controller();
    hold(controller, stick([1, 0, 0, 0]), 1);
    const out = controller.process(
      stick([1, 0, 0, 0]),
      { pan: 10, tilt: 100 },
      1100,
    );
    expect(out.pan).toBe(10 + controller.coarseSpeed / 10);
  });

  it("transmet la gâchette comme intensité", () => {
    const out = new Controller().process(
      stick([0, 0, 0, 0], 0.4),
      { pan: 1, tilt: 1 },
      0,
    );
    expect(out.lightIntensity).toBe(0.4);
  });

  it("un stick dans la zone morte ne bouge jamais la lyre", () => {
    const controller = new Controller();
    const inDeadzone = fc.double({
      min: -controller.deadzone,
      max: controller.deadzone,
      noNaN: true,
    });
    const byte = fc.integer({ min: 0, max: 255 });
    fc.assert(
      fc.property(
        fc.array(inDeadzone, { minLength: 4, maxLength: 4 }),
        byte,
        byte,
        fc.integer({ min: 0, max: 10_000 }),
        (axes, pan, tilt, now) => {
          const out = new Controller().process(stick(axes), { pan, tilt }, now);
          expect(out.pan).toBeUndefined();
          expect(out.tilt).toBeUndefined();
        },
      ),
    );
  });

  it("pan et tilt restent des octets 0–255, quelles que soient les entrées", () => {
    const axis = fc.double({ min: -1, max: 1, noNaN: true });
    const frame = fc.record({
      axes: fc.array(axis, { minLength: 4, maxLength: 4 }),
      dt: fc.integer({ min: 0, max: 5000 }),
    });
    fc.assert(
      fc.property(fc.array(frame, { maxLength: 50 }), (frames) => {
        const controller = new Controller();
        let current = { pan: 128, tilt: 128 };
        let now = 0;
        for (const { axes, dt } of frames) {
          now += dt;
          const out = controller.process(stick(axes), current, now);
          current = {
            pan: out.pan ?? current.pan,
            tilt: out.tilt ?? current.tilt,
          };
          for (const v of [current.pan, current.tilt]) {
            expect(Number.isInteger(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(255);
          }
        }
      }),
    );
  });
});
