import { DatabaseSync } from "node:sqlite";
import Dmx from "../src/main/application/ports/dmx";
import {
  CHANNEL,
  DMX_CHANNELS,
  FIXTURE_CHANNELS,
  channelValue,
} from "../src/shared/dmx";
import { DmxPort } from "../src/shared/api";
import Light, { LightInput } from "../src/shared/types/lights";
import { openSqliteDatabase } from "../src/main/adapters/database/sqlite-database";
import SqliteLightRepository from "../src/main/adapters/database/sqlite-light.repository";
import SqlitePositionRepository from "../src/main/adapters/database/sqlite-position.repository";
import SqliteAnimationRepository from "../src/main/adapters/database/sqlite-animation.repository";
import ManageLights from "../src/main/application/use-cases/lights/manage-lights";
import ControlLights from "../src/main/application/use-cases/lights/control-lights";
import ManagePositions from "../src/main/application/use-cases/positions/manage-positions";
import ManageAnimations from "../src/main/application/use-cases/animations/manage-animations";
import AnimationPlayer from "../src/main/application/use-cases/animations/animation-player";

/**
 * The only fake: the serial port is hardware. It stores raw values, without clamping,
 * so core tests see exactly what the core sends (DmxUniverse clamps, and is tested on its own).
 */
export class FakeDmx implements Dmx {
  private readonly frame: number[] = new Array(DMX_CHANNELS).fill(0);
  /** Every update, in order: to count writes or prove a light never writes outside its range. */
  readonly updates: Record<number, number>[] = [];
  private running = false;

  get written(): Set<number> {
    return new Set(this.updates.flatMap((u) => Object.keys(u).map(Number)));
  }

  /** The connected port, and the ones "plugged in": a listed port in `broken` does not open. */
  port: string | undefined;
  plugged = ["/dev/ttyUSB0", "COM3"];
  broken: string[] = [];

  async listPorts(): Promise<DmxPort[]> {
    return this.plugged.map((path) => ({ path, label: path }));
  }

  async start(port: string): Promise<void> {
    if (this.broken.includes(port)) throw new Error(`port occupé : ${port}`);
    this.port = port;
    this.running = true;
  }

  async stop(): Promise<void> {
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }

  update(channels: Record<number, number>): void {
    this.updates.push({ ...channels });
    for (const [channel, value] of Object.entries(channels))
      this.frame[Number(channel) - 1] = value;
  }

  getChannels(): number[] {
    return [...this.frame];
  }
}

/** A fixture-sized light; `aLight({ dmxStart: 17 })` moves dmxEnd with it. */
export function aLight(overrides: Partial<LightInput> = {}): LightInput {
  const dmxStart = overrides.dmxStart ?? 1;
  return {
    name: "Lyre",
    dmxStart,
    dmxEnd: dmxStart + FIXTURE_CHANNELS - 1,
    ...overrides,
  };
}

/** What the DMX is sending on one of the light's channels: `sent(dmx, light, "pan")`. */
export function sent(
  dmx: Dmx,
  light: Light,
  channel: keyof typeof CHANNEL,
): number {
  return channelValue(dmx.getChannels(), light, CHANNEL[channel]);
}

export type Core = {
  db: DatabaseSync;
  dmx: FakeDmx;
  lightRepository: SqliteLightRepository;
  positionRepository: SqlitePositionRepository;
  animationRepository: SqliteAnimationRepository;
  controlLights: ControlLights;
  manageLights: ManageLights;
  managePositions: ManagePositions;
  manageAnimations: ManageAnimations;
  animationPlayer: AnimationPlayer;
};

/** The core wired as composition-root does, on a throwaway database and a FakeDmx. */
export function setup(): Core {
  const db = openSqliteDatabase(":memory:");
  const lightRepository = new SqliteLightRepository(db);
  const positionRepository = new SqlitePositionRepository(db);
  const animationRepository = new SqliteAnimationRepository(db);
  const dmx = new FakeDmx();
  const controlLights = new ControlLights(
    dmx,
    lightRepository,
    positionRepository,
  );
  const manageLights = new ManageLights(lightRepository, controlLights);
  const managePositions = new ManagePositions(positionRepository);
  const manageAnimations = new ManageAnimations(animationRepository);
  const animationPlayer = new AnimationPlayer(manageAnimations, controlLights);
  return {
    db,
    dmx,
    lightRepository,
    positionRepository,
    animationRepository,
    controlLights,
    manageLights,
    managePositions,
    manageAnimations,
    animationPlayer,
  };
}
