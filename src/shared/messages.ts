export const STATE_NAMES = [
  "test-state",
  "home-state",
  "animation-state",
  "position-state",
] as const;
export type StateName = (typeof STATE_NAMES)[number];
export type IntensityMode = "static" | "dynamic";

export type ControllerInputs = { axes: number[]; buttons: number[] };
export type StartAnimationData = { animationId: string; lightId: string };

export enum AppMessageType {
  ForceState = "force-state",
  SetColor = "set-color",
  GoToPosition = "goto-position",
  SelectLight = "select-light",
  SetPan = "set-pan",
  SetTilt = "set-tilt",
  StartAnimation = "start-animation",
  StopAnimationAnimationId = "stop-animation-animation-id",
  StopAnimationLightId = "stop-animation-light-id",
  ControllerUpdate = "controller-update",
  SetIntensityMode = "set-intensity-mode",
}

/**
 * Commands renderer → main ("app-message" channel).
 * A union of plain objects, not classes: IPC copies the data and drops the prototype.
 */
export type AppMessage =
  | { type: AppMessageType.ForceState; data: StateName }
  | { type: AppMessageType.SetColor; data: string } // hex, "#rrggbb" or "#rgb"
  | { type: AppMessageType.GoToPosition; data: string }
  | { type: AppMessageType.SelectLight; data: string }
  | { type: AppMessageType.SetPan; data: number }
  | { type: AppMessageType.SetTilt; data: number }
  | { type: AppMessageType.StartAnimation; data: StartAnimationData }
  | { type: AppMessageType.StopAnimationAnimationId; data: string }
  | { type: AppMessageType.StopAnimationLightId; data: string }
  | { type: AppMessageType.ControllerUpdate; data: ControllerInputs }
  | { type: AppMessageType.SetIntensityMode; data: IntensityMode };
