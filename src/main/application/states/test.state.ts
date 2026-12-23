import { hexToRgb } from "../../../shared/color";
import {
  AppMessage,
  AppMessageType,
  ControllerInputs,
  IntensityMode,
} from "../../../shared/messages";
import Controller from "../../domain/controller";
import AnimationPlayer from "../use-cases/animations/animation-player";
import ControlLights from "../use-cases/lights/control-lights";
import State from "./state";

/**
 * Full free test of one light: aim it (gamepad, pan/tilt, saved positions), color,
 * dimmer on the gamepad trigger, and playing an animation on it.
 */
export class TestState extends State {
  readonly type = "test-state";
  private animationPlayer: AnimationPlayer;
  private controlLights: ControlLights;
  private controller = new Controller();
  selectedLightId = ""; // set by "select-light" when the screen opens
  intensityMode: IntensityMode = "static";

  constructor(animationPlayer: AnimationPlayer, controlLights: ControlLights) {
    super();
    this.animationPlayer = animationPlayer;
    this.controlLights = controlLights;
  }

  onEnter(): void {
    this.animationPlayer.resume();
  }

  private onControllerEvent(controls: ControllerInputs): void {
    const out = this.controller.process(
      controls,
      this.controlLights.getCurrentPanAndTilt(this.selectedLightId),
    );
    if (out.pan !== undefined) {
      this.controlLights.setPan(this.selectedLightId, out.pan);
    }
    if (out.tilt !== undefined) {
      this.controlLights.setTilt(this.selectedLightId, out.tilt);
    }
    if (out.lightIntensity !== undefined) {
      const level =
        this.intensityMode === "dynamic"
          ? out.lightIntensity
          : 1 - out.lightIntensity;
      this.controlLights.setDimmer(this.selectedLightId, level);
    }
  }

  onExit(): void {
    this.intensityMode = "static";
    this.animationPlayer.pause();
    if (this.selectedLightId)
      this.controlLights.setDimmer(this.selectedLightId, 1); // none selected yet: nothing to restore
  }

  public onMessage(message: AppMessage): void {
    switch (message.type) {
      case AppMessageType.ControllerUpdate: {
        this.onControllerEvent(message.data);
        break;
      }
      case AppMessageType.SetColor: {
        this.controlLights.setColor(
          this.selectedLightId,
          hexToRgb(message.data),
        );
        break;
      }
      case AppMessageType.SetPan: {
        this.controlLights.setPan(this.selectedLightId, message.data);
        break;
      }
      case AppMessageType.SetTilt: {
        this.controlLights.setTilt(this.selectedLightId, message.data);
        break;
      }
      case AppMessageType.SetIntensityMode: {
        this.intensityMode = message.data;
        break;
      }
      case AppMessageType.StartAnimation: {
        this.controlLights.setDimmer(message.data.lightId, 1);
        this.animationPlayer.play(
          message.data.animationId,
          message.data.lightId,
        );
        break;
      }
      case AppMessageType.StopAnimationLightId: {
        this.animationPlayer.stopOnLight(message.data);
        break;
      }
      case AppMessageType.SelectLight: {
        this.selectedLightId = message.data;
        break;
      }
      case AppMessageType.GoToPosition: {
        this.controlLights.goToPosition(this.selectedLightId, message.data);
        break;
      }
      // Not handled in this state.
      case AppMessageType.ForceState:
      case AppMessageType.StopAnimationAnimationId:
        break;
      default: {
        const unknown: never = message;
        throw new Error(`Unknown app message: ${JSON.stringify(unknown)}`);
      }
    }
  }
}

export default TestState;
