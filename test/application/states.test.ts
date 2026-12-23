import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Core, aLight, sent, setup } from "../support";
import { StateMachine } from "../../src/main/application/states/state-machine";
import HomeState from "../../src/main/application/states/home.state";
import TestState from "../../src/main/application/states/test.state";
import PositionState from "../../src/main/application/states/position.state";
import { AnimationState } from "../../src/main/application/states/animation.state";
import State from "../../src/main/application/states/state";
import {
  AppMessage,
  AppMessageType,
  StateName,
} from "../../src/shared/messages";
import { ActionType } from "../../src/shared/types/animations";
import Light from "../../src/shared/types/lights";

let s: Core;
let machine: StateMachine;
let light: Light;

const send = (message: AppMessage): void => machine.handleMessage(message);
const goTo = (state: StateName): void =>
  send({ type: AppMessageType.ForceState, data: state });
const select = (lightId: string): void =>
  send({ type: AppMessageType.SelectLight, data: lightId });
const elapse = (ms = 0): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
/** Gamepad frame: left stick pushed right by `x`, trigger pressed by `trigger`. */
const gamepad = (x: number, trigger = 0): AppMessage => ({
  type: AppMessageType.ControllerUpdate,
  data: { axes: [x, 0, 0, 0], buttons: [0, 0, 0, 0, 0, 0, 0, trigger] },
});

beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "log").mockImplementation(() => {});
  s = setup();
  light = s.manageLights.create(aLight());
  machine = new StateMachine([
    new HomeState(s.animationPlayer, s.controlLights),
    new TestState(s.animationPlayer, s.controlLights),
    new PositionState(s.controlLights),
    new AnimationState(s.animationPlayer),
  ]);
  await machine.startStateMachine();
});

afterEach(async () => {
  s.animationPlayer.pause();
  await elapse(10_000);
  vi.useRealTimers();
});

const loopingPan = (): string =>
  s.manageAnimations.create({
    name: "va-et-vient",
    loop: true,
    steps: [
      [{ type: ActionType.SetPan, data: 10 }],
      [{ type: ActionType.Wait, data: 100 }],
      [{ type: ActionType.SetPan, data: 20 }],
      [{ type: ActionType.Wait, data: 100 }],
    ],
  }).id;

describe("StateMachine", () => {
  it("démarre sur l'accueil", () => {
    expect(machine.currentState?.type).toBe("home-state");
  });

  it("change de mode sur un message force-state", () => {
    goTo("test-state");

    expect(machine.currentState?.type).toBe("test-state");
  });

  it("ignore un mode inconnu", () => {
    goTo("inconnu" as StateName);

    expect(machine.currentState?.type).toBe("home-state");
  });

  it("démarre sur l'accueil même s'il n'est pas le premier mode", async () => {
    const other = new StateMachine([
      new PositionState(s.controlLights),
      new HomeState(s.animationPlayer, s.controlLights),
    ]);

    await other.startStateMachine();

    expect(other.currentState?.type).toBe("home-state");
  });

  it("refuse de démarrer sans mode accueil", async () => {
    await expect(new StateMachine([]).startStateMachine()).rejects.toThrow(
      "Unable to start state machine",
    );
  });

  it("ignore les messages reçus avant le démarrage", () => {
    const notStarted = new StateMachine([new PositionState(s.controlLights)]);

    notStarted.handleMessage({
      type: AppMessageType.ForceState,
      data: "position-state",
    });
    notStarted.handleMessage({ type: AppMessageType.SetPan, data: 1 });

    expect(notStarted.currentState).toBeNull();
  });

  it("ne transmet pas un message que le mode ne gère pas", () => {
    send({ type: AppMessageType.SetPan, data: 99 });

    expect(sent(s.dmx, light, "pan")).toBe(0);
  });
});

describe("mode accueil", () => {
  it("lancer une animation allume le gradateur et la joue", async () => {
    s.controlLights.setDimmer(light.id, 0);

    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });
    await elapse();

    expect(sent(s.dmx, light, "dimmer")).toBe(255);
    expect(sent(s.dmx, light, "pan")).toBe(10);
  });

  it("quitter l'accueil met les animations en pause, y revenir les reprend", async () => {
    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });
    await elapse(50);

    goTo("position-state");
    await elapse(500);
    expect(sent(s.dmx, light, "pan")).toBe(10);

    goTo("home-state");
    await elapse(150);
    expect(sent(s.dmx, light, "pan")).toBe(20);
  });

  it("arrête une animation par son id", () => {
    const id = loopingPan();
    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: id, lightId: light.id },
    });

    send({ type: AppMessageType.StopAnimationAnimationId, data: id });

    expect(s.animationPlayer.listPlaying().size).toBe(0);
  });

  it("arrête l'animation d'une lyre", () => {
    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });

    send({ type: AppMessageType.StopAnimationLightId, data: light.id });

    expect(s.animationPlayer.listPlaying().size).toBe(0);
  });
});

describe("mode test", () => {
  beforeEach(() => {
    goTo("test-state");
    select(light.id);
  });

  it("pilote pan, tilt et couleur de la lyre sélectionnée", () => {
    send({ type: AppMessageType.SetPan, data: 40 });
    send({ type: AppMessageType.SetTilt, data: 50 });
    send({ type: AppMessageType.SetColor, data: "#ff8000" });

    expect(sent(s.dmx, light, "pan")).toBe(40);
    expect(sent(s.dmx, light, "tilt")).toBe(50);
    expect(sent(s.dmx, light, "green")).toBe(128);
  });

  it("en mode static, gâchette relâchée = pleine intensité", () => {
    send(gamepad(0, 0));

    expect(sent(s.dmx, light, "dimmer")).toBe(255);
  });

  it("en mode static, la gâchette baisse l'intensité", () => {
    send(gamepad(0, 0.25));

    expect(sent(s.dmx, light, "dimmer")).toBe(191);
  });

  it("une manette sans gâchette ne touche pas l'intensité", () => {
    s.controlLights.setDimmer(light.id, 0.2);

    send({
      type: AppMessageType.ControllerUpdate,
      data: { axes: [0, 0, 0, 0], buttons: [] },
    });

    expect(sent(s.dmx, light, "dimmer")).toBe(51);
  });

  it("en mode dynamic, gâchette relâchée = éteint", () => {
    send({ type: AppMessageType.SetIntensityMode, data: "dynamic" });

    send(gamepad(0, 0));

    expect(sent(s.dmx, light, "dimmer")).toBe(0);
  });

  it("la manette tourne et incline la lyre sélectionnée", () => {
    s.controlLights.setPan(light.id, 100);
    s.controlLights.setTilt(light.id, 100);
    const stickUpRight: AppMessage = {
      type: AppMessageType.ControllerUpdate,
      data: { axes: [1, -1, 0, 0], buttons: [] },
    };

    send(stickUpRight);
    send(stickUpRight);

    expect(sent(s.dmx, light, "pan")).toBeGreaterThan(100);
    expect(sent(s.dmx, light, "tilt")).toBeGreaterThan(100);
  });

  it("revenir sur le mode courant ne le réinitialise pas", () => {
    send({ type: AppMessageType.SetIntensityMode, data: "dynamic" });
    send(gamepad(0, 0));

    goTo("test-state");

    expect(sent(s.dmx, light, "dimmer")).toBe(0);
  });

  it("quitter le mode sans lyre sélectionnée ne bloque pas le changement de mode", async () => {
    // A machine of its own: the shared one already selected a light in beforeEach.
    const fresh = new StateMachine([
      new HomeState(s.animationPlayer, s.controlLights),
      new TestState(s.animationPlayer, s.controlLights),
    ]);
    await fresh.startStateMachine();
    fresh.handleMessage({
      type: AppMessageType.ForceState,
      data: "test-state",
    });

    fresh.handleMessage({
      type: AppMessageType.ForceState,
      data: "home-state",
    });

    expect(fresh.currentState?.type).toBe("home-state");
  });

  it("lancer une animation allume le gradateur", () => {
    s.controlLights.setDimmer(light.id, 0);

    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });

    expect(sent(s.dmx, light, "dimmer")).toBe(255);
  });

  it("quitter le mode test pour le mode position met les animations en pause", async () => {
    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });
    await elapse(50);

    goTo("position-state");
    await elapse(500);

    expect(sent(s.dmx, light, "pan")).toBe(10);
  });

  it("va à une position enregistrée", () => {
    const position = s.managePositions.create({ name: "P", isDefault: false });
    s.managePositions.saveConfigForLight(light.id, position.id, {
      pan: 7,
      tilt: 8,
    });

    send({ type: AppMessageType.GoToPosition, data: position.id });

    expect(sent(s.dmx, light, "pan")).toBe(7);
  });

  it("quitter le mode rallume la lyre et remet le mode static", () => {
    send({ type: AppMessageType.SetIntensityMode, data: "dynamic" });
    send(gamepad(0, 0));

    goTo("home-state");

    expect(sent(s.dmx, light, "dimmer")).toBe(255);
    goTo("test-state");
    send(gamepad(0, 0));
    expect(sent(s.dmx, light, "dimmer")).toBe(255);
  });

  it("joue puis arrête une animation sur la lyre", async () => {
    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });
    await elapse();
    expect(sent(s.dmx, light, "pan")).toBe(10);

    send({ type: AppMessageType.StopAnimationLightId, data: light.id });

    expect(s.animationPlayer.listPlaying().size).toBe(0);
  });
});

describe("mode position", () => {
  it("la manette ne pilote que la lyre sélectionnée", () => {
    const other = s.manageLights.create(aLight({ dmxStart: 17 }));
    s.controlLights.setPan(light.id, 100);
    s.controlLights.setPan(other.id, 100);
    goTo("position-state");
    select(light.id);

    send(gamepad(1));
    send(gamepad(1));

    expect(sent(s.dmx, light, "pan")).toBeGreaterThan(100);
    expect(sent(s.dmx, other, "pan")).toBe(100);
  });

  it("règle pan/tilt et va à une position", () => {
    const position = s.managePositions.create({ name: "P", isDefault: false });
    s.managePositions.saveConfigForLight(light.id, position.id, {
      pan: 3,
      tilt: 4,
    });
    goTo("position-state");
    select(light.id);

    send({ type: AppMessageType.SetPan, data: 50 });
    send({ type: AppMessageType.SetTilt, data: 60 });
    expect(sent(s.dmx, light, "pan")).toBe(50);
    expect(sent(s.dmx, light, "tilt")).toBe(60);

    send({ type: AppMessageType.GoToPosition, data: position.id });
    expect(sent(s.dmx, light, "tilt")).toBe(4);
  });

  it("la manette incline la lyre sélectionnée", () => {
    s.controlLights.setTilt(light.id, 100);
    goTo("position-state");
    select(light.id);
    const stickUp: AppMessage = {
      type: AppMessageType.ControllerUpdate,
      data: { axes: [0, -1, 0, 0], buttons: [] },
    };

    send(stickUp);
    send(stickUp);

    expect(sent(s.dmx, light, "tilt")).toBeGreaterThan(100);
  });
});

describe("mode animation", () => {
  it("quitter le mode animation met les animations en pause", async () => {
    goTo("animation-state");
    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: loopingPan(), lightId: light.id },
    });
    await elapse(50);

    goTo("position-state");
    await elapse(500);

    expect(sent(s.dmx, light, "pan")).toBe(10);
  });

  it("joue, arrête par lyre puis par id", async () => {
    goTo("animation-state");
    expect(machine.currentState?.type).toBe("animation-state");
    const id = loopingPan();

    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: id, lightId: light.id },
    });
    await elapse();
    expect(sent(s.dmx, light, "pan")).toBe(10);

    send({ type: AppMessageType.StopAnimationLightId, data: light.id });
    expect(s.animationPlayer.listPlaying().size).toBe(0);

    send({
      type: AppMessageType.StartAnimation,
      data: { animationId: id, lightId: light.id },
    });
    send({ type: AppMessageType.StopAnimationAnimationId, data: id });
    expect(s.animationPlayer.listPlaying().size).toBe(0);
  });
});

describe("messages hors du mode", () => {
  /** One message of each type: what a mode does not handle must be ignored, not rejected. */
  const every: Record<AppMessageType, AppMessage> = {
    [AppMessageType.ForceState]: {
      type: AppMessageType.ForceState,
      data: "home-state",
    },
    [AppMessageType.SetColor]: {
      type: AppMessageType.SetColor,
      data: "#ff0000",
    },
    [AppMessageType.GoToPosition]: {
      type: AppMessageType.GoToPosition,
      data: "p",
    },
    [AppMessageType.SelectLight]: {
      type: AppMessageType.SelectLight,
      data: "l",
    },
    [AppMessageType.SetPan]: { type: AppMessageType.SetPan, data: 1 },
    [AppMessageType.SetTilt]: { type: AppMessageType.SetTilt, data: 1 },
    [AppMessageType.StartAnimation]: {
      type: AppMessageType.StartAnimation,
      data: { animationId: "a", lightId: "l" },
    },
    [AppMessageType.StopAnimationAnimationId]: {
      type: AppMessageType.StopAnimationAnimationId,
      data: "a",
    },
    [AppMessageType.StopAnimationLightId]: {
      type: AppMessageType.StopAnimationLightId,
      data: "l",
    },
    [AppMessageType.ControllerUpdate]: gamepad(1),
    [AppMessageType.SetIntensityMode]: {
      type: AppMessageType.SetIntensityMode,
      data: "dynamic",
    },
  };
  const { ForceState, SetColor, GoToPosition, SelectLight, SetPan, SetTilt } =
    AppMessageType;
  const { StartAnimation, StopAnimationAnimationId, StopAnimationLightId } =
    AppMessageType;
  const { ControllerUpdate, SetIntensityMode } = AppMessageType;
  const outside = [
    ForceState,
    SetColor,
    GoToPosition,
    SelectLight,
    SetPan,
    SetTilt,
    ControllerUpdate,
    SetIntensityMode,
  ];
  const modes = (): [string, State, AppMessageType[]][] => [
    ["accueil", new HomeState(s.animationPlayer, s.controlLights), outside],
    ["animation", new AnimationState(s.animationPlayer), outside],
    [
      "position",
      new PositionState(s.controlLights),
      [
        ForceState,
        SetColor,
        StartAnimation,
        StopAnimationAnimationId,
        StopAnimationLightId,
        SetIntensityMode,
      ],
    ],
    [
      "test",
      new TestState(s.animationPlayer, s.controlLights),
      [ForceState, StopAnimationAnimationId],
    ],
  ];

  it("chaque mode ignore les messages qu'il ne gère pas, sans rien envoyer", () => {
    for (const [name, mode, ignored] of modes()) {
      const before = s.dmx.updates.length;

      for (const type of ignored) mode.onMessage(every[type]);

      expect(s.dmx.updates.length, name).toBe(before);
    }
  });

  it("chaque mode rejette un type de message inconnu", () => {
    // Past the IPC validation: the `never` default must not swallow it.
    const unknown = { type: "inconnu" } as unknown as AppMessage;

    for (const [name, mode] of modes())
      expect(() => mode.onMessage(unknown), name).toThrow(
        'Unknown app message: {"type":"inconnu"}',
      );
  });
});
