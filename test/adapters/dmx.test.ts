import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fc from "fast-check";

type Callback = (e?: Error | null) => void;

// The serial port is hardware: this one records what DmxUniverse asks of it, in order.
const port = vi.hoisted(() => ({
  options: {} as Record<string, unknown>,
  isOpen: false,
  list: [] as Record<string, string>[],
  openError: null as Error | null,
  writeError: null as Error | null,
  events: [] as string[],
}));
vi.mock("serialport", () => ({
  SerialPort: class {
    private closed = false;
    static async list(): Promise<Record<string, string>[]> {
      return port.list;
    }
    constructor(options: Record<string, unknown>) {
      port.options = options;
    }
    get isOpen(): boolean {
      return port.isOpen;
    }
    open(cb: Callback): void {
      port.isOpen = !port.openError;
      cb(port.openError);
    }
    drain(cb: Callback): void {
      cb();
    }
    set(o: { brk: boolean }, cb: Callback): void {
      if (this.closed) return cb(new Error("Port is not open"));
      // Strict on purpose: a missing brk is not a mark.
      port.events.push({ true: "break", false: "mark" }[String(o.brk)] ?? "?");
      cb(null);
    }
    write(frame: Buffer, cb: Callback): void {
      port.events.push(`frame ${frame[0]} ${frame[1]} (${frame.length})`);
      cb(port.writeError);
    }
    close(cb: Callback): void {
      this.closed = true;
      port.isOpen = false;
      port.events.push("close");
      cb();
    }
  },
}));

import DmxUniverse from "../../src/main/adapters/dmx/dmx";

const universe = (): DmxUniverse => new DmxUniverse();
const frames = (): number =>
  port.events.filter((e) => e.startsWith("frame")).length;
const elapse = (ms: number): Promise<unknown> =>
  vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(port, {
    options: {},
    isOpen: false,
    list: [],
    openError: null,
    writeError: null,
    events: [],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DmxUniverse : la trame", () => {
  it("n'est pas en marche avant start", () => {
    expect(universe().isRunning()).toBe(false);
  });

  it("canal 1 = premier octet envoyé après le start code", () => {
    const dmx = universe();

    dmx.update({ 1: 10, 512: 20 });

    expect(dmx.getChannels()[0]).toBe(10);
    expect(dmx.getChannels()[511]).toBe(20);
    expect(dmx.getChannels()).toHaveLength(512);
  });

  it("borne au lieu de reboucler : 256 donne 255, pas 0", () => {
    const dmx = universe();

    dmx.update({ 1: 256, 2: -4, 3: 127.6 });

    expect(dmx.getChannels().slice(0, 3)).toEqual([255, 0, 128]);
  });

  it("envoie toujours un octet entier 0–255, quelle que soit la valeur", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 512 }),
        fc.double({ noNaN: true }),
        (channel, value) => {
          const dmx = universe();

          dmx.update({ [channel]: value });

          const out = dmx.getChannels()[channel - 1];
          expect(Number.isInteger(out)).toBe(true);
          expect(out).toBe(Math.min(255, Math.max(0, Math.round(value))));
        },
      ),
    );
  });

  it("refuse tout canal hors de 1–512, start code compris", () => {
    const outside = fc.oneof(
      fc.integer({ max: 0 }),
      fc.integer({ min: 513 }),
      fc.double({ noInteger: true, noNaN: true }),
    );
    fc.assert(
      fc.property(outside, (channel) => {
        const dmx = universe();

        expect(() => dmx.update({ [channel]: 1 })).toThrow(/DMX channel/);
        expect(dmx.getChannels().every((v) => v === 0)).toBe(true);
      }),
    );
  });
});

describe("DmxUniverse : le port série", () => {
  it("est réglé en DMX512 : 250 000 bauds, 8 bits, 2 bits de stop, sans parité", async () => {
    await universe().start("/dev/ttyUSB0");

    expect(port.options).toEqual({
      path: "/dev/ttyUSB0",
      baudRate: 250000,
      dataBits: 8,
      stopBits: 2,
      parity: "none",
      autoOpen: false,
    });
  });

  it("envoie la trame en boucle, chacune précédée d'un break", async () => {
    const dmx = universe();
    dmx.update({ 1: 42 });

    await dmx.start("/dev/ttyUSB0");
    await elapse(120);

    expect(dmx.isRunning()).toBe(true);
    expect(port.events.slice(0, 6)).toEqual([
      "break",
      "mark",
      "frame 0 42 (513)",
      "break",
      "mark",
      "frame 0 42 (513)",
    ]);
  });

  it("stop arrête la boucle et ferme le port", async () => {
    const dmx = universe();
    await dmx.start("/dev/ttyUSB0");
    await elapse(120);

    await dmx.stop();
    const framesAtStop = frames();
    await elapse(500);

    expect(dmx.isRunning()).toBe(false);
    expect(port.isOpen).toBe(false);
    expect(port.events).toContain("close");
    expect(frames()).toBe(framesAtStop);
  });

  it("stop sur un port jamais ouvert ne tente pas de le fermer", async () => {
    await universe().stop();

    expect(port.events).not.toContain("close");
  });

  it("une erreur d'écriture arrête la boucle sans faire planter le main", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    port.writeError = new Error("câble débranché");
    const dmx = universe();

    await dmx.start("/dev/ttyUSB0");
    await elapse(200);

    expect(dmx.isRunning()).toBe(false);
    expect(frames()).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      "DMX loop stopped:",
      port.writeError,
    );
  });

  it("start échoue si le port ne s'ouvre pas", async () => {
    port.openError = new Error("pas de lyre branchée");
    const dmx = universe();

    await expect(dmx.start("/dev/ttyUSB0")).rejects.toThrow(
      "pas de lyre branchée",
    );
    expect(dmx.isRunning()).toBe(false);
  });

  it("changer de port ne laisse qu'une seule boucle, sur le nouveau", async () => {
    const dmx = universe();
    await dmx.start("/dev/ttyUSB0");
    await elapse(10); // the first loop is asleep between two frames

    await dmx.stop();
    await dmx.start("COM3");
    port.events = [];
    await elapse(500);

    expect(port.options.path).toBe("COM3");
    expect(dmx.isRunning()).toBe(true);
    expect(frames()).toBeLessThanOrEqual(10); // one frame every 51 ms, twice as many with two loops
  });

  it("l'erreur de l'ancien port n'arrête pas le nouveau", async () => {
    const dmx = universe();
    await dmx.start("/dev/ttyUSB0"); // the first loop is inside its break

    await dmx.stop();
    await dmx.start("COM3");
    await elapse(200);

    expect(dmx.isRunning()).toBe(true);
  });

  it("liste les adaptateurs USB en premier, avec leur fabricant", async () => {
    port.list = [
      { path: "/dev/ttyS0" },
      { path: "/dev/ttyUSB0", vendorId: "0403", manufacturer: "FTDI" },
    ];

    expect(await universe().listPorts()).toEqual([
      { path: "/dev/ttyUSB0", label: "/dev/ttyUSB0 (FTDI)" },
      { path: "/dev/ttyS0", label: "/dev/ttyS0" },
    ]);
  });
});
