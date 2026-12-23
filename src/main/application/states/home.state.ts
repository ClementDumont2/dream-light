import State from "./state";
import AnimationPlayer from "../use-cases/animations/animation-player";
import { AppMessage, AppMessageType } from "../../../shared/messages";
import ControlLights from "../use-cases/lights/control-lights";

export default class HomeState extends State {
  readonly type = "home-state";
  private animationPlayer: AnimationPlayer;
  private controlLights: ControlLights;

  constructor(animationPlayer: AnimationPlayer, controlLights: ControlLights) {
    super();
    this.animationPlayer = animationPlayer;
    this.controlLights = controlLights;
  }

  onEnter(): void {
    this.animationPlayer.resume();
  }

  onExit(): void {
    this.animationPlayer.pause();
  }

  public onMessage(message: AppMessage): void {
    switch (message.type) {
      case AppMessageType.StartAnimation: {
        this.controlLights.setDimmer(message.data.lightId, 1);
        this.animationPlayer.play(
          message.data.animationId,
          message.data.lightId,
        );
        break;
      }
      case AppMessageType.StopAnimationAnimationId: {
        this.animationPlayer.stop(message.data);
        break;
      }
      case AppMessageType.StopAnimationLightId: {
        this.animationPlayer.stopOnLight(message.data);
        break;
      }
      // Not handled in this state.
      case AppMessageType.ForceState:
      case AppMessageType.SetColor:
      case AppMessageType.GoToPosition:
      case AppMessageType.SelectLight:
      case AppMessageType.SetPan:
      case AppMessageType.SetTilt:
      case AppMessageType.ControllerUpdate:
      case AppMessageType.SetIntensityMode:
        break;
      default: {
        const unknown: never = message;
        throw new Error(`Unknown app message: ${JSON.stringify(unknown)}`);
      }
    }
  }
}
