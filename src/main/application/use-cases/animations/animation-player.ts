import Animation, {
  Action,
  ActionType,
} from "../../../../shared/types/animations";
import { ColorsDefault } from "../../../../shared/color";
import { wait } from "../../../utils/time";
import ManageAnimations from "./manage-animations";
import ControlLights from "../lights/control-lights";

// A looping animation made only of instant actions would never yield: the stop message could not get in.
const LOOP_PAUSE_MS = 25;

/**
 * Owns the animations playing on each light (one per light). Writes only through ControlLights.
 * Playback only runs while a state allows it (resume / pause); the queue survives in between.
 */
export default class AnimationPlayer {
  private readonly manageAnimations: ManageAnimations;
  private readonly controlLights: ControlLights;
  private readonly playing = new Map<string, Animation>(); // lightId → animation
  // One runner per light, so a light started mid-way doesn't wait for another light's (maybe looping) animation.
  private readonly runners = new Map<string, Promise<void>>();
  private resumed = false;

  constructor(
    manageAnimations: ManageAnimations,
    controlLights: ControlLights,
  ) {
    this.manageAnimations = manageAnimations;
    this.controlLights = controlLights;
  }

  resume(): void {
    this.resumed = true;
    for (const lightId of this.playing.keys()) this.run(lightId);
  }

  pause(): void {
    this.resumed = false;
  }

  /** A copy: callers must not edit the queue behind the player's back. */
  listPlaying(): Map<string, Animation> {
    return new Map(this.playing);
  }

  /** Replaces whatever this light was playing, at its next step. */
  play(animationId: string, lightId: string): void {
    const animation = this.manageAnimations.getById(animationId);
    this.playing.set(lightId, animation);
    if (this.resumed) this.run(lightId);
  }

  stop(animationId: string): void {
    for (const [lightId, animation] of this.playing)
      if (animation.id === animationId) this.playing.delete(lightId);
  }

  stopOnLight(lightId: string): void {
    this.playing.delete(lightId);
  }

  // A runner still finishing its step picks up a new animation on its own: never start a second one.
  private run(lightId: string): void {
    if (this.runners.has(lightId)) return;
    this.runners.set(
      lightId,
      this.playLight(lightId).finally(() => this.runners.delete(lightId)),
    );
  }

  /** Plays the light's animation until it is stopped, replaced or, unless looping, done. */
  private async playLight(lightId: string): Promise<void> {
    let animation: Animation | undefined;
    while (this.resumed && (animation = this.playing.get(lightId))) {
      for (const step of animation.steps) {
        if (!this.resumed || this.playing.get(lightId) !== animation) break;
        // Actions of a step run together; the next step waits for all of them.
        // One failing action (e.g. a position not set for this light) must not kill the animation.
        await Promise.all(
          step.map((action) => this.runAction(lightId, action)),
        ).catch((e) =>
          console.error(`Animation ${animation?.id} on ${lightId}:`, e),
        );
      }
      // Paused before the end: the steps were cut short, the animation stays queued for resume().
      if (
        this.resumed &&
        !animation.loop &&
        this.playing.get(lightId) === animation
      )
        this.playing.delete(lightId);
      await wait(LOOP_PAUSE_MS);
    }
    // Done or stopped (not paused: the next state takes over the light): back to neutral.
    if (this.resumed && !this.playing.has(lightId))
      this.controlLights.goToDefaultPosition(lightId);
  }

  private async runAction(lightId: string, action: Action): Promise<void> {
    switch (action.type) {
      case ActionType.SetColor:
        return this.controlLights.setColor(
          lightId,
          action.resetColor
            ? ColorsDefault["black"]
            : (action.data ?? ColorsDefault["red"]),
        );
      case ActionType.SetPan:
        return this.controlLights.setPan(lightId, action.data);
      case ActionType.SetTilt:
        return this.controlLights.setTilt(lightId, action.data);
      case ActionType.SetDimmer:
        return this.controlLights.setDimmer(lightId, action.data);
      case ActionType.GoToPosition:
        return this.controlLights.goToPosition(lightId, action.data);
      case ActionType.Wait:
        return wait(action.data);
      default: {
        const unknown: never = action;
        throw new Error(`Unknown animation action: ${JSON.stringify(unknown)}`);
      }
    }
  }
}
