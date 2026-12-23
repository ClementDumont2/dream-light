import { ipcMain } from "electron";
import { LightInput } from "../../../shared/types/lights";
import { PositionConfig } from "../../../shared/types/positions";
import {
  AppMessage,
  AppMessageType,
  ControllerInputs,
  STATE_NAMES,
  StateName,
} from "../../../shared/messages";
import { StateMachine } from "../../application/states/state-machine";
import ManageLights from "../../application/use-cases/lights/manage-lights";
import ManageAnimations from "../../application/use-cases/animations/manage-animations";
import AnimationPlayer from "../../application/use-cases/animations/animation-player";
import ManagePositions from "../../application/use-cases/positions/manage-positions";
import ControlLights from "../../application/use-cases/lights/control-lights";
import ConnectDmx from "../../application/use-cases/dmx/connect-dmx";
import Animation, {
  Action,
  ActionType,
  AnimationInput,
  Step,
} from "../../../shared/types/animations";
import { RGB } from "../../../shared/color";

export default function registerIpc(dependencies: {
  stateMachine: StateMachine;
  manageLights: ManageLights;
  managePositions: ManagePositions;
  manageAnimations: ManageAnimations;
  animationPlayer: AnimationPlayer;
  controlLights: ControlLights;
  connectDmx: ConnectDmx;
}): void {
  // One-way channel: nobody awaits a reply, so a throw here would only reach Electron's uncaught-exception handler.
  ipcMain.on("app-message", (_, msg: unknown) => {
    try {
      dependencies.stateMachine.handleMessage(toAppMessage(msg));
    } catch (e) {
      console.error("app-message rejected:", msg, e);
    }
  });
  startListeners(
    dependencies.manageLights,
    dependencies.managePositions,
    dependencies.manageAnimations,
    dependencies.animationPlayer,
    dependencies.controlLights,
    dependencies.connectDmx,
  );
}

function startListeners(
  manageLights: ManageLights,
  managePositions: ManagePositions,
  manageAnimations: ManageAnimations,
  animationPlayer: AnimationPlayer,
  controlLights: ControlLights,
  connectDmx: ConnectDmx,
): void {
  startLightListeners(manageLights);
  startPositionListeners(managePositions);
  startAnimationListeners(manageAnimations, animationPlayer);
  startDmxListeners(controlLights, connectDmx);
}

function startLightListeners(manageLights: ManageLights): void {
  ipcMain.handle("get-all-lights", () => manageLights.list());
  ipcMain.handle("get-light-by-id", (_, id: unknown) =>
    manageLights.getById(toId(id)),
  );
  ipcMain.handle("add-light", (_, light: unknown) =>
    manageLights.create(toLight(light)),
  );
  ipcMain.handle("update-light", (_, id: unknown, light: unknown) =>
    manageLights.update({ id: toId(id), ...toLight(light) }),
  );
}

function startPositionListeners(managePositions: ManagePositions): void {
  ipcMain.handle("get-all-positions", () => managePositions.list());
  ipcMain.handle("get-all-positions-by-light-id", (_, lightId: unknown) =>
    managePositions.listByLightId(toId(lightId)),
  );
  // Contract (shared/api.ts): the renderer sends a name; a new position is never the default.
  ipcMain.handle("add-position", (_, name: unknown) =>
    managePositions.create({ name: toName(name), isDefault: false }),
  );
  ipcMain.handle("set-default-position", (_, positionId: unknown) =>
    managePositions.setDefaultPosition(toId(positionId)),
  );
  ipcMain.handle(
    "save-position-config",
    (_, lightId: unknown, positionId: unknown, config: unknown) =>
      managePositions.saveConfigForLight(
        toId(lightId),
        toId(positionId),
        toPositionConfig(config),
      ),
  );
}

function startAnimationListeners(
  manageAnimations: ManageAnimations,
  animationPlayer: AnimationPlayer,
): void {
  ipcMain.handle("get-all-animations", () => manageAnimations.list());
  ipcMain.handle("get-all-playing-animations", () =>
    animationPlayer.listPlaying(),
  );
  ipcMain.handle("get-animation", (_, animationId: unknown) =>
    manageAnimations.getById(toId(animationId)),
  );
  // Contract (shared/api.ts): the renderer gets the generated id back.
  ipcMain.handle(
    "create-animation",
    (_, animation: unknown) =>
      manageAnimations.create(toAnimationInput(animation)).id,
  );
  ipcMain.handle("save-animation", (_, animation: unknown) =>
    manageAnimations.update(toAnimation(animation)),
  );
  ipcMain.handle("delete-animation", (_, animationId: unknown) =>
    manageAnimations.delete(toId(animationId)),
  );
}

function startDmxListeners(
  controlLights: ControlLights,
  connectDmx: ConnectDmx,
): void {
  ipcMain.handle("get-dmx-state", () => controlLights.getDmxState());
  ipcMain.handle("get-dmx-settings", () => connectDmx.getSettings());
  ipcMain.handle("connect-dmx", (_, port: unknown) =>
    connectDmx.connect(toPort(port)),
  );
}

// Renderer input is untrusted: everything is checked here, before the core (conventions.md, DMX level 1).
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isName = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= 100;
// `${v}` would call the renderer's own toString: a crafted value makes building the message throw instead.
const show = (v: unknown): string => {
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return typeof v;
  }
};
const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};

function toLight(v: unknown): LightInput {
  const l = asRecord(v);
  if (!isName(l.name) || !isInt(l.dmxStart) || !isInt(l.dmxEnd))
    throw new Error("Invalid light");
  return { name: l.name.trim(), dmxStart: l.dmxStart, dmxEnd: l.dmxEnd };
}

function toName(v: unknown): string {
  if (!isName(v)) throw new Error("Invalid name");
  return v;
}

function toByte(v: unknown): number {
  if (!isInt(v) || v < 0 || v > 255)
    throw new Error(`Not a DMX value 0–255: ${show(v)}`);
  return v;
}

function toPositionConfig(v: unknown): PositionConfig {
  const p = asRecord(v);
  return { pan: toByte(p.pan), tilt: toByte(p.tilt) };
}

// Every entity id is a UUID string (seeded animations and the neutral position: a fixed name).
function toId(v: unknown): string {
  if (typeof v !== "string" || !v) throw new Error("Invalid id");
  return v;
}

function toPort(v: unknown): string {
  if (typeof v !== "string" || !v) throw new Error("Invalid DMX port");
  return v;
}

function toHexColor(v: unknown): string {
  if (typeof v !== "string" || !/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v))
    throw new Error(`Invalid color: ${show(v)}`);
  return v;
}

function toRgb(v: unknown): RGB {
  const c = asRecord(v);
  return { r: toByte(c.r), g: toByte(c.g), b: toByte(c.b) };
}

function toStateName(v: unknown): StateName {
  if (!STATE_NAMES.includes(v as StateName))
    throw new Error(`Unknown state: ${show(v)}`);
  return v as StateName;
}

function toNumbers(v: unknown): number[] {
  if (!Array.isArray(v) || !v.every(Number.isFinite))
    throw new Error("Invalid number list");
  return v;
}

function toControllerInputs(v: unknown): ControllerInputs {
  const c = asRecord(v);
  return { axes: toNumbers(c.axes), buttons: toNumbers(c.buttons) };
}

function toAppMessage(v: unknown): AppMessage {
  const m = asRecord(v);
  const type = m.type as AppMessageType;
  switch (type) {
    case AppMessageType.ForceState:
      return { type, data: toStateName(m.data) };
    case AppMessageType.SetColor:
      return { type, data: toHexColor(m.data) };
    case AppMessageType.SetPan:
    case AppMessageType.SetTilt:
      return { type, data: toByte(m.data) };
    case AppMessageType.GoToPosition:
    case AppMessageType.SelectLight:
    case AppMessageType.StopAnimationAnimationId:
    case AppMessageType.StopAnimationLightId:
      return { type, data: toId(m.data) };
    case AppMessageType.StartAnimation: {
      const d = asRecord(m.data);
      return {
        type,
        data: { animationId: toId(d.animationId), lightId: toId(d.lightId) },
      };
    }
    case AppMessageType.ControllerUpdate:
      return { type, data: toControllerInputs(m.data) };
    case AppMessageType.SetIntensityMode:
      if (m.data !== "static" && m.data !== "dynamic")
        throw new Error(`Invalid intensity mode: ${show(m.data)}`);
      return { type, data: m.data };
    default: {
      const unknown: never = type;
      throw new Error(`Unknown app message: ${show(unknown)}`);
    }
  }
}

// Rebuilt field by field: a malformed step stored in the DB would make the player throw at every loop.
function toAction(v: unknown): Action {
  const a = asRecord(v);
  const type = a.type as ActionType;
  switch (type) {
    case ActionType.SetPan:
    case ActionType.SetTilt:
      return { type, data: toByte(a.data) };
    case ActionType.SetDimmer:
      // A ratio (ControlLights.setDimmer): the block shows it as a %.
      if (typeof a.data !== "number" || !(a.data >= 0 && a.data <= 1))
        throw new Error(`Invalid dimmer level: ${show(a.data)}`);
      return { type, data: a.data };
    case ActionType.Wait:
      if (typeof a.data !== "number" || !(a.data >= 0) || !isFinite(a.data))
        throw new Error(`Invalid wait: ${show(a.data)}`);
      return { type, data: a.data };
    case ActionType.GoToPosition:
      if (typeof a.data !== "string" || !a.data)
        throw new Error("Choisir une position pour chaque bloc « aller à »");
      return { type, data: a.data };
    case ActionType.SetColor:
      return {
        type,
        resetColor: a.resetColor === true,
        data: a.data === undefined ? undefined : toRgb(a.data),
      };
    default: {
      const unknown: never = type;
      throw new Error(`Unknown animation action: ${show(unknown)}`);
    }
  }
}

function toSteps(v: unknown): Step[] {
  if (!Array.isArray(v) || !v.every(Array.isArray))
    throw new Error("Invalid animation steps");
  return v.map((step: unknown[]) => step.map(toAction));
}

function toAnimationInput(v: unknown): AnimationInput {
  const a = asRecord(v);
  if (!isName(a.name) || typeof a.loop !== "boolean")
    throw new Error("Invalid animation");
  return { name: a.name.trim(), loop: a.loop, steps: toSteps(a.steps) };
}

function toAnimation(v: unknown): Animation {
  return { id: toId(asRecord(v).id), ...toAnimationInput(v) };
}
