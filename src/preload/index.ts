import { contextBridge, ipcRenderer } from "electron";
import { electronAPI } from "@electron-toolkit/preload";
import Api from "../shared/api";
import { AppMessage, AppMessageType } from "../shared/messages";

const send = (msg: AppMessage): void => ipcRenderer.send("app-message", msg);

// Custom APIs for renderer
const api: Api = {
  forceState: (state) => {
    send({ type: AppMessageType.ForceState, data: state });
  },
  selectLight: (lightId: string) =>
    send({ type: AppMessageType.SelectLight, data: lightId }),
  getAllLights: () => ipcRenderer.invoke("get-all-lights"),
  getLightById: (id) => ipcRenderer.invoke("get-light-by-id", id),
  addLight: (light) => ipcRenderer.invoke("add-light", light),
  updateLight: (id, light) => ipcRenderer.invoke("update-light", id, light),
  getAllPositions: () => ipcRenderer.invoke("get-all-positions"),
  getAllPositionsByLightId: (lightId) =>
    ipcRenderer.invoke("get-all-positions-by-light-id", lightId),
  addPosition: (name) => ipcRenderer.invoke("add-position", name),
  setDefaultPosition: (positionId) =>
    ipcRenderer.invoke("set-default-position", positionId),
  savePositionConfig: (lightId, positionId, config) =>
    ipcRenderer.invoke("save-position-config", lightId, positionId, config),
  getAllAnimations: () => ipcRenderer.invoke("get-all-animations"),
  getAllPlayingAnimations: () =>
    ipcRenderer.invoke("get-all-playing-animations"),
  getAnimation: (animationId) =>
    ipcRenderer.invoke("get-animation", animationId),
  createAnimation: (animation) =>
    ipcRenderer.invoke("create-animation", animation),
  saveAnimation: (animation) => ipcRenderer.invoke("save-animation", animation),
  deleteAnimation: (animationId) =>
    ipcRenderer.invoke("delete-animation", animationId),
  startAnimation: (animationId, lightId) =>
    send({
      type: AppMessageType.StartAnimation,
      data: {
        animationId: animationId,
        lightId: lightId,
      },
    }),
  startAnimations(animations) {
    animations.forEach((a) => {
      api.startAnimation(a.animationId, a.lightId);
    });
  },
  setIntensityMode: (intensityMode) => {
    send({
      type: AppMessageType.SetIntensityMode,
      data: intensityMode,
    });
  },
  setColor(color) {
    send({ type: AppMessageType.SetColor, data: color });
  },
  setPan(pan) {
    send({ type: AppMessageType.SetPan, data: pan });
  },
  setTilt(tilt) {
    send({ type: AppMessageType.SetTilt, data: tilt });
  },
  stopAnimationByAnimationId(animationId) {
    send({
      type: AppMessageType.StopAnimationAnimationId,
      data: animationId,
    });
  },
  stopAnimationByLightId(lightId) {
    send({
      type: AppMessageType.StopAnimationLightId,
      data: lightId,
    });
  },
  getDmxState: () => ipcRenderer.invoke("get-dmx-state"),
  getDmxSettings: () => ipcRenderer.invoke("get-dmx-settings"),
  connectDmx: (port) => ipcRenderer.invoke("connect-dmx", port),
  goToPosition(positionId) {
    send({
      type: AppMessageType.GoToPosition,
      data: positionId,
    });
  },
  sendControllerUpdate(axes, buttons) {
    send({
      type: AppMessageType.ControllerUpdate,
      data: { axes: axes, buttons: buttons },
    });
  },
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("electron", electronAPI);
    contextBridge.exposeInMainWorld("api", api);
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI;
  // @ts-ignore (define in dts)
  window.api = api;
}
