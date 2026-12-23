import { beforeEach, describe, expect, it, vi } from "vitest";
import ConnectDmx from "../../src/main/application/use-cases/dmx/connect-dmx";
import SqliteSettingRepository from "../../src/main/adapters/database/sqlite-setting.repository";
import { FakeDmx, setup } from "../support";

let dmx: FakeDmx;
let restart: (defaultPort?: string) => ConnectDmx;

beforeEach(() => {
  const core = setup();
  dmx = core.dmx;
  restart = (defaultPort) =>
    new ConnectDmx(dmx, new SqliteSettingRepository(core.db), defaultPort);
});

describe("ConnectDmx", () => {
  it("sans port choisi, l'app démarre déconnectée", async () => {
    await restart().connectToCurrentPort();

    expect(dmx.isRunning()).toBe(false);
  });

  it("sans port choisi, prend le port par défaut", async () => {
    await restart("/dev/ttyUSB0").connectToCurrentPort();

    expect(dmx.port).toBe("/dev/ttyUSB0");
  });

  it("le dernier port choisi est repris au redémarrage, avant le port par défaut", async () => {
    await restart().connect("/dev/ttyUSB0");
    await restart().connect("COM3");

    await restart("/dev/ttyUSB0").connectToCurrentPort();

    expect(dmx.port).toBe("COM3");
  });

  it("donne le port choisi et les ports branchés", async () => {
    await restart().connect("COM3");

    expect(await restart().getSettings()).toEqual({
      port: "COM3",
      ports: [
        { path: "/dev/ttyUSB0", label: "/dev/ttyUSB0" },
        { path: "COM3", label: "COM3" },
      ],
    });
  });

  it("refuse un chemin qui n'est pas un port série, sans couper la connexion", async () => {
    await restart().connect("COM3");

    await expect(restart().connect("/etc/passwd")).rejects.toThrow(
      "Interface introuvable : /etc/passwd",
    );
    expect(dmx.isRunning()).toBe(true);
  });

  it("un port qui ne s'ouvre pas n'est pas retenu", async () => {
    await restart().connect("COM3");
    dmx.broken = ["/dev/ttyUSB0"];

    await expect(restart().connect("/dev/ttyUSB0")).rejects.toThrow("occupé");

    expect((await restart().getSettings()).port).toBe("COM3");
  });

  it("un port qui ne s'ouvre pas ne coupe pas l'interface qui marchait", async () => {
    await restart().connect("COM3");
    dmx.broken = ["/dev/ttyUSB0"];

    await expect(restart().connect("/dev/ttyUSB0")).rejects.toThrow("occupé");

    expect(dmx.isRunning()).toBe(true);
    expect(dmx.port).toBe("COM3");
  });

  it("un port qui ne s'ouvre pas ne rallume pas une interface arrêtée", async () => {
    await restart().connect("COM3");
    await dmx.stop();
    dmx.broken = ["/dev/ttyUSB0"];

    await expect(restart().connect("/dev/ttyUSB0")).rejects.toThrow("occupé");

    expect(dmx.isRunning()).toBe(false);
  });

  it("si l'ancienne interface ne revient pas, l'erreur reste celle du port choisi", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await restart().connect("COM3");
    dmx.broken = ["/dev/ttyUSB0", "COM3"];

    await expect(restart().connect("/dev/ttyUSB0")).rejects.toThrow(
      "port occupé : /dev/ttyUSB0",
    );
  });
});
