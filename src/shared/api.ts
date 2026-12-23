import Animation, { AnimationInput } from "./types/animations";
import Light, { LightInput } from "./types/lights";
import { StateName } from "./messages";
import { LightPosition, Position, PositionConfig } from "./types/positions";

export type DmxState = { connected: boolean; channels: number[] };
export type DmxPort = { path: string; label: string };
/** `port` is undefined until one is chosen; it may be missing from `ports` when unplugged. */
export type DmxSettings = { port: string | undefined; ports: DmxPort[] };

/**
 * Interface of the API to send messages from the renderer to the main process
 */
export default interface Api {
  //States
  forceState(state: StateName): void;

  //Lights
  selectLight(lightId: string): void;
  getAllLights(): Promise<Light[]>;
  getLightById(id: string): Promise<Light>;
  addLight(light: LightInput): Promise<Light>;
  updateLight(id: string, light: LightInput): Promise<void>;

  setPan(pan: number): void;
  setTilt(tilt: number): void;
  setColor(color: string): void;
  setIntensityMode(intensityMode: "static" | "dynamic"): void;

  //Positions
  getAllPositions(): Promise<Position[]>; // global, without any light's pan/tilt
  getAllPositionsByLightId(lightId: string): Promise<LightPosition[]>;
  goToPosition(positionId: string): void;
  addPosition(name: string): Promise<Position>;
  setDefaultPosition(positionId: string): Promise<void>; // the one listed first, « (Défaut) »
  savePositionConfig(
    lightId: string,
    positionId: string,
    config: PositionConfig,
  ): Promise<void>;

  //Animations
  getAllAnimations(): Promise<Animation[]>;
  getAllPlayingAnimations(): Promise<Map<string, Animation>>;
  getAnimation(animationId: string): Promise<Animation>;
  createAnimation(animation: AnimationInput): Promise<string>; // returns the generated id
  deleteAnimation(animationId: string): void;
  saveAnimation(animation: Animation): Promise<void>; // rejects on an invalid animation
  startAnimation(animationId: string, lightId: string): void;
  startAnimations(animations: { animationId: string; lightId: string }[]): void;
  stopAnimationByAnimationId(animationId: string): void;
  stopAnimationByLightId(lightId: string): void;

  //Infra
  getDmxState(): Promise<DmxState>;
  getDmxSettings(): Promise<DmxSettings>;
  connectDmx(port: string): Promise<void>; // rejects when the port does not open

  //Inputs
  sendControllerUpdate(axes: number[], buttons: number[]): void;
}
