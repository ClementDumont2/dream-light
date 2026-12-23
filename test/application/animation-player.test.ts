import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Core, aLight, sent, setup } from "../support";
import { Action, ActionType, Step } from "../../src/shared/types/animations";
import Light from "../../src/shared/types/lights";

const pan = (data: number): Action => ({ type: ActionType.SetPan, data });
const tilt = (data: number): Action => ({ type: ActionType.SetTilt, data });
const wait = (data: number): Action => ({ type: ActionType.Wait, data });

/** Lets the player's async loop run for `ms` of fake time. */
const elapse = (ms = 0): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

let s: Core;
let light: Light;

function anAnimation(steps: Step[], loop = false): string {
  return s.manageAnimations.create({ name: "a", loop, steps }).id;
}

beforeEach(() => {
  vi.useFakeTimers();
  s = setup();
  light = s.manageLights.create(aLight());
});

afterEach(async () => {
  // A looping animation would keep its runner alive after the test.
  s.animationPlayer.pause();
  await elapse(10_000);
  vi.useRealTimers();
});

describe("AnimationPlayer", () => {
  it("joue les étapes dans l'ordre, en respectant les attentes", async () => {
    const id = anAnimation([[pan(10)], [wait(100)], [pan(20)]]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse(50);
    expect(sent(s.dmx, light, "pan")).toBe(10);

    await elapse(100);
    expect(sent(s.dmx, light, "pan")).toBe(20);
  });

  it("joue ensemble les actions d'une même étape", async () => {
    const id = anAnimation([[pan(10), tilt(30)]]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse();

    expect([sent(s.dmx, light, "pan"), sent(s.dmx, light, "tilt")]).toEqual([
      10, 30,
    ]);
  });

  it("une animation sans boucle s'arrête et sort de la liste en cours", async () => {
    const id = anAnimation([[pan(10)]]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse(100);

    expect(s.animationPlayer.listPlaying().size).toBe(0);
  });

  it("une animation en boucle recommence", async () => {
    const id = anAnimation(
      [[pan(10)], [wait(100)], [pan(20)], [wait(100)]],
      true,
    );
    s.animationPlayer.resume();
    s.animationPlayer.play(id, light.id);
    await elapse(150);

    await elapse(100);

    expect(sent(s.dmx, light, "pan")).toBe(10);
    expect(s.animationPlayer.listPlaying().get(light.id)?.id).toBe(id);
  });

  it("stop arrête l'animation sur toutes les lyres qui la jouent, et seulement elle", () => {
    const other = s.manageLights.create(aLight({ dmxStart: 17 }));
    const third = s.manageLights.create(aLight({ dmxStart: 33 }));
    const id = anAnimation([[wait(1000)]], true);
    const kept = anAnimation([[wait(1000)]], true);
    s.animationPlayer.play(id, light.id);
    s.animationPlayer.play(id, other.id);
    s.animationPlayer.play(kept, third.id);

    s.animationPlayer.stop(id);

    expect([...s.animationPlayer.listPlaying().keys()]).toEqual([third.id]);
  });

  it("une lyre n'a qu'un lecteur : reprendre deux fois ne double pas les actions", async () => {
    const id = anAnimation([[pan(10)], [wait(100)]]);
    s.animationPlayer.resume();
    s.animationPlayer.play(id, light.id);
    const before = s.dmx.updates.length;

    s.animationPlayer.resume();
    await elapse(500);

    expect(s.dmx.updates.length).toBe(before);
  });

  it("une animation remplacée s'arrête à l'étape suivante, sans finir ses étapes", async () => {
    const first = anAnimation([[pan(10)], [wait(100)], [pan(11)], [wait(100)]]);
    const second = anAnimation([[pan(99)], [wait(1000)]], true);
    s.animationPlayer.resume();
    s.animationPlayer.play(first, light.id);
    await elapse(50);

    s.animationPlayer.play(second, light.id);
    await elapse(110);

    expect(sent(s.dmx, light, "pan")).toBe(99);
  });

  it("la fin d'une animation sans boucle ne retire pas celle qui l'a remplacée", async () => {
    const short = anAnimation([[wait(100)]]);
    const next = anAnimation([[wait(1000)]], true);
    s.animationPlayer.resume();
    s.animationPlayer.play(short, light.id);
    await elapse(50);

    s.animationPlayer.play(next, light.id);
    await elapse(200);

    expect(s.animationPlayer.listPlaying().get(light.id)?.id).toBe(next);
  });

  it("stopOnLight n'arrête que la lyre visée", () => {
    const other = s.manageLights.create(aLight({ dmxStart: 17 }));
    const id = anAnimation([[wait(1000)]], true);
    s.animationPlayer.play(id, light.id);
    s.animationPlayer.play(id, other.id);

    s.animationPlayer.stopOnLight(light.id);

    expect([...s.animationPlayer.listPlaying().keys()]).toEqual([other.id]);
  });

  it("n'avance pas tant que la lecture est en pause, et reprend avec resume", async () => {
    const id = anAnimation([[pan(10)]]);

    s.animationPlayer.play(id, light.id);
    await elapse(100);
    expect(sent(s.dmx, light, "pan")).toBe(0);

    s.animationPlayer.resume();
    await elapse();
    expect(sent(s.dmx, light, "pan")).toBe(10);
  });

  it("pause fige une animation en cours", async () => {
    const id = anAnimation([[pan(10)], [wait(100)], [pan(20)]]);
    s.animationPlayer.resume();
    s.animationPlayer.play(id, light.id);
    await elapse(50);

    s.animationPlayer.pause();
    await elapse(200);

    expect(sent(s.dmx, light, "pan")).toBe(10);
    expect(s.animationPlayer.listPlaying().size).toBe(1);
  });

  it("jouer une animation sur une lyre remplace la précédente", async () => {
    const first = anAnimation([[pan(10)], [wait(100)]], true);
    const second = anAnimation([[pan(99)], [wait(100)]], true);
    s.animationPlayer.resume();
    s.animationPlayer.play(first, light.id);
    await elapse(50);

    s.animationPlayer.play(second, light.id);
    await elapse(200);

    expect(sent(s.dmx, light, "pan")).toBe(99);
    expect(s.animationPlayer.listPlaying().get(light.id)?.id).toBe(second);
  });

  it("une action qui échoue ne tue pas l'animation", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const id = anAnimation([
      [{ type: ActionType.GoToPosition, data: "jamais-reglee" }],
      [pan(42)],
    ]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse(100);

    expect(sent(s.dmx, light, "pan")).toBe(42);
  });

  it("signale une action inconnue sans tuer l'animation", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    // Past the IPC validation, e.g. a row written by an older version of the app.
    const unknown = { type: "inconnue" } as unknown as Action;
    const id = anAnimation([[unknown], [pan(42)]]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse(100);

    expect(error).toHaveBeenCalledWith(
      `Animation ${id} on ${light.id}:`,
      new Error('Unknown animation action: {"type":"inconnue"}'),
    );
    expect(sent(s.dmx, light, "pan")).toBe(42);
  });

  it("une boucle d'actions instantanées laisse passer un stop", async () => {
    const id = anAnimation([[pan(1)]], true);
    s.animationPlayer.resume();
    s.animationPlayer.play(id, light.id);
    await elapse(100);

    s.animationPlayer.stop(id);
    await elapse(100);

    expect(s.animationPlayer.listPlaying().size).toBe(0);
  });

  it.each<[string, Action, string, number]>([
    [
      "une couleur",
      { type: ActionType.SetColor, data: { r: 0, g: 200, b: 0 } },
      "green",
      200,
    ],
    [
      "une couleur par défaut (rouge)",
      { type: ActionType.SetColor },
      "red",
      255,
    ],
    [
      "un retour au noir",
      {
        type: ActionType.SetColor,
        resetColor: true,
        data: { r: 9, g: 9, b: 9 },
      },
      "red",
      0,
    ],
    ["un tilt", tilt(77), "tilt", 77],
    ["un gradateur", { type: ActionType.SetDimmer, data: 0.2 }, "dimmer", 51],
  ])("joue %s", async (_, action, channel, expected) => {
    s.controlLights.setColor(light.id, { r: 9, g: 9, b: 9 });
    const id = anAnimation([[action]]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse();

    expect(sent(s.dmx, light, channel as "red")).toBe(expected);
  });

  it("joue un « aller à » vers la position réglée pour la lyre", async () => {
    const position = s.managePositions.create({ name: "P", isDefault: false });
    s.managePositions.saveConfigForLight(light.id, position.id, {
      pan: 5,
      tilt: 6,
    });
    const id = anAnimation([
      [{ type: ActionType.GoToPosition, data: position.id }],
    ]);
    s.animationPlayer.resume();

    s.animationPlayer.play(id, light.id);
    await elapse();

    expect(sent(s.dmx, light, "tilt")).toBe(6);
  });

  it("refuse une animation inconnue", () => {
    expect(() => s.animationPlayer.play("inconnue", light.id)).toThrow(
      /not found/,
    );
  });

  describe("retour à la position neutre (par défaut)", () => {
    let neutral: string;
    beforeEach(() => {
      neutral = s.managePositions.create({ name: "N", isDefault: true }).id;
      s.managePositions.saveConfigForLight(light.id, neutral, {
        pan: 5,
        tilt: 6,
      });
    });
    const atNeutral = (): number[] => [
      sent(s.dmx, light, "pan"),
      sent(s.dmx, light, "tilt"),
    ];

    it("à la fin d'une animation sans boucle", async () => {
      const id = anAnimation([[pan(10), tilt(30)], [wait(100)]]);
      s.animationPlayer.resume();

      s.animationPlayer.play(id, light.id);
      await elapse(50);
      expect(atNeutral()).toEqual([10, 30]);

      await elapse(100);
      expect(atNeutral()).toEqual([5, 6]);
    });

    it("quand l'animation est arrêtée", async () => {
      const id = anAnimation([[pan(10)], [wait(100)]], true);
      s.animationPlayer.resume();
      s.animationPlayer.play(id, light.id);
      await elapse(50);

      s.animationPlayer.stopOnLight(light.id);
      await elapse(100);

      expect(atNeutral()).toEqual([5, 6]);
    });

    it("pas entre deux animations, ni à la pause", async () => {
      const first = anAnimation([[pan(10)], [wait(100)]]);
      const second = anAnimation([[pan(20)], [wait(1000)]], true);
      s.animationPlayer.resume();
      s.animationPlayer.play(first, light.id);
      await elapse(50);

      s.animationPlayer.play(second, light.id);
      await elapse(100);
      s.animationPlayer.pause();
      await elapse(2000);

      expect(sent(s.dmx, light, "pan")).toBe(20);
    });

    it("ne bouge pas si la position neutre n'est pas réglée pour la lyre", async () => {
      const other = s.manageLights.create(aLight({ dmxStart: 17 }));
      const id = anAnimation([[pan(10)]]);
      s.animationPlayer.resume();

      s.animationPlayer.play(id, other.id);
      await elapse(100);

      expect(sent(s.dmx, other, "pan")).toBe(10);
    });
  });

  it("listPlaying renvoie une copie : la modifier ne change pas la lecture", () => {
    const id = anAnimation([[wait(1000)]], true);
    s.animationPlayer.play(id, light.id);

    s.animationPlayer.listPlaying().clear();

    expect(s.animationPlayer.listPlaying().size).toBe(1);
  });
});
