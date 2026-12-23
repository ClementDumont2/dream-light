import { AppMessage, AppMessageType } from "../../../shared/messages";
import State from "./state";
import AnimationPlayer from "../use-cases/animations/animation-player";

export class AnimationState extends State {
  readonly type = "animation-state";
  private animationPlayer: AnimationPlayer;
  constructor(animationPlayer: AnimationPlayer) {
    super();
    this.animationPlayer = animationPlayer;
  }

  public onEnter(): void {
    this.animationPlayer.resume();
  }

  public onExit(): void {
    this.animationPlayer.pause();
  }

  public onMessage(message: AppMessage): void | string {
    switch (message.type) {
      case AppMessageType.StartAnimation: {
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
