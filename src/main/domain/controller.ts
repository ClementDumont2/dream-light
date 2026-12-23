import { ControllerInputs } from "../../shared/messages";
import { PositionConfig } from "../../shared/types/positions";

export type ControllerResult = {
  pan?: number;
  tilt?: number;
  lightIntensity?: number;
};

// Standard Gamepad mapping (Xbox): left stick = axes 0/1, right stick = axes 2/3.
const AXIS = { panCoarse: 0, tiltCoarse: 1, panFine: 2, tiltFine: 3 };

/** One per screen that aims a light with the gamepad: it keeps the sub-unit position between frames. */
export default class Controller {
  deadzone = 0.12;
  // Calibration knobs: DMX units per second with the stick fully pushed.
  coarseSpeed = 80;
  fineSpeed = 8;
  buttonTrigger = 7;

  // Sub-unit position, so a slightly pushed stick still moves (slowly) instead of rounding to 0.
  private pan = 0;
  private tilt = 0;
  private lastTime = 0;

  /**
   * The stick sets a speed, not a position: the light stays where it is when the stick is released,
   * and holding it longer reaches any value. `current` is what the DMX is sending right now.
   * `now` is a parameter so a test can drive time.
   */
  process(
    { axes, buttons }: ControllerInputs,
    current: PositionConfig,
    now = Date.now(),
  ): ControllerResult {
    const dt = Math.min(0.1, (now - this.lastTime) / 1000); // seconds, capped after a pause
    this.lastTime = now;
    // Something else moved the light (inputs, position, other light): start from there.
    if (Math.round(this.pan) !== current.pan) this.pan = current.pan;
    if (Math.round(this.tilt) !== current.tilt) this.tilt = current.tilt;

    const speed = (coarse: number, fine: number): number =>
      this.curve(axes[coarse]) * this.coarseSpeed +
      this.curve(axes[fine]) * this.fineSpeed;
    const clamp = (v: number): number => Math.min(255, Math.max(0, v));
    this.pan = clamp(this.pan + speed(AXIS.panCoarse, AXIS.panFine) * dt);
    // Stick Y is -1 when pushed up: up = tilt up.
    this.tilt = clamp(this.tilt - speed(AXIS.tiltCoarse, AXIS.tiltFine) * dt);

    const out: ControllerResult = {};
    if (Math.round(this.pan) !== current.pan) out.pan = Math.round(this.pan);
    if (Math.round(this.tilt) !== current.tilt)
      out.tilt = Math.round(this.tilt);
    out.lightIntensity = buttons[this.buttonTrigger];
    return out;
  }

  /** Deadzone, then quadratic: small pushes are much slower, for precise aiming. */
  private curve(v = 0): number {
    const a = Math.abs(v);
    if (a <= this.deadzone) return 0;
    const n = Math.min(1, (a - this.deadzone) / (1 - this.deadzone));
    return Math.sign(v) * n * n;
  }
}
