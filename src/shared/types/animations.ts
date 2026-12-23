import { RGB } from "../color";

/**
 * Light Animation interface
 */
export default interface Animation {
  id: string;
  name: string;
  steps: Step[];
  loop: boolean;
}

export type AnimationInput = Omit<Animation, "id">;

/**
 * Enum representing every action possible in an animation
 */
export enum ActionType {
  SetColor = "set-color",
  SetPan = "set-pan",
  SetTilt = "set-tilt",
  GoToPosition = "go-to-postion",
  SetDimmer = "set-dimmer",
  Wait = "wait",
}

export type Step = Action[];

/**
 * An action on a light
 */
export type Action =
  | { type: ActionType.SetColor; resetColor?: boolean; data?: RGB }
  | { type: ActionType.SetPan; data: number }
  | { type: ActionType.SetTilt; data: number }
  | { type: ActionType.GoToPosition; data: string }
  | { type: ActionType.Wait; data: number }
  | { type: ActionType.SetDimmer; data: number };
