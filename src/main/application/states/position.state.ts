import {
  AppMessage,
  AppMessageType,
  ControllerInputs,
} from "../../../shared/messages";
import ControlLights from "../use-cases/lights/control-lights";
import State from "./state";
import Controller from "../../domain/controller";

/** Creating a position with the gamepad: aim one light (stick, pan/tilt inputs, start from a saved position). */
export class PositionState extends State {
  readonly type = "position-state";
  private controlLights: ControlLights;
  private controler = new Controller();
  selectedLightId = ""; // set by "select-light" when the screen opens

  constructor(controlLights: ControlLights) {
    super();
    this.controlLights = controlLights;
  }

  onEnter(): void {
    // Nothing to resume: aiming a light plays no animation here.
  }

  private onControllerEvent(controls: ControllerInputs): void {
    const out = this.controler.process(
      controls,
      this.controlLights.getCurrentPanAndTilt(this.selectedLightId),
    );
    if (out.pan !== undefined) {
      this.controlLights.setPan(this.selectedLightId, out.pan);
    }
    if (out.tilt !== undefined) {
      this.controlLights.setTilt(this.selectedLightId, out.tilt);
    }
  }

  onExit(): void {
    // Nothing to pause or restore.
  }

  public onMessage(message: AppMessage): void {
    switch (message.type) {
      case AppMessageType.ControllerUpdate: {
        this.onControllerEvent(message.data);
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
      case AppMessageType.SetColor:
      case AppMessageType.StartAnimation:
      case AppMessageType.StopAnimationAnimationId:
      case AppMessageType.StopAnimationLightId:
      case AppMessageType.SetIntensityMode:
        break;
      default: {
        const unknown: never = message;
        throw new Error(`Unknown app message: ${JSON.stringify(unknown)}`);
      }
    }
  }
}

export default PositionState;
