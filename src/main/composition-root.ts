import { existsSync } from "node:fs";
import Dmx from "./application/ports/dmx";
import { StateMachine } from "./application/states/state-machine";
import HomeState from "./application/states/home.state";
import TestState from "./application/states/test.state";
import PositionState from "./application/states/position.state";
import { AnimationState } from "./application/states/animation.state";
import ManageLights from "./application/use-cases/lights/manage-lights";
import ControlLights from "./application/use-cases/lights/control-lights";
import ManagePositions from "./application/use-cases/positions/manage-positions";
import ManageAnimations from "./application/use-cases/animations/manage-animations";
import AnimationPlayer from "./application/use-cases/animations/animation-player";
import ConnectDmx from "./application/use-cases/dmx/connect-dmx";
import {
  openSqliteDatabase,
  seedDefaults,
} from "./adapters/database/sqlite-database";
import SqliteLightRepository from "./adapters/database/sqlite-light.repository";
import SqlitePositionRepository from "./adapters/database/sqlite-position.repository";
import SqliteAnimationRepository from "./adapters/database/sqlite-animation.repository";
import SqliteSettingRepository from "./adapters/database/sqlite-setting.repository";
import DmxUniverse from "./adapters/dmx/dmx";
import registerIpc from "./adapters/ipc/register-ipc";

export type App = {
  dmx: Dmx;
  stateMachine: StateMachine;
  controlLights: ControlLights;
  connectDmx: ConnectDmx;
};

/**
 * The only place that knows the concrete adapters. Each object is built once here and shared:
 * Dmx (serial port), AnimationPlayer (playing animations) and StateMachine hold state that must stay unique.
 */
export default function compose(): App {
  const databasePath = requireEnv("DATABASE_PATH");
  // Seeds a new database only: an existing one (the device's, in production) is never touched.
  const isNewDatabase = !existsSync(databasePath);
  const db = openSqliteDatabase(databasePath);
  if (isNewDatabase) seedDefaults(db);
  const lightRepository = new SqliteLightRepository(db);
  const positionRepository = new SqlitePositionRepository(db);
  const animationRepository = new SqliteAnimationRepository(db);
  const settingRepository = new SqliteSettingRepository(db);
  const dmx = new DmxUniverse();
  const connectDmx = new ConnectDmx(
    dmx,
    settingRepository,
    process.env["DMX_DEFAULT_PORT"],
  );

  const managePositions = new ManagePositions(positionRepository);
  const manageAnimations = new ManageAnimations(animationRepository);
  const controlLights = new ControlLights(
    dmx,
    lightRepository,
    positionRepository,
  );
  const manageLights = new ManageLights(lightRepository, controlLights);
  const animationPlayer = new AnimationPlayer(manageAnimations, controlLights);

  const stateMachine = new StateMachine([
    new HomeState(animationPlayer, controlLights),
    new TestState(animationPlayer, controlLights),
    new PositionState(controlLights),
    new AnimationState(animationPlayer),
  ]);

  registerIpc({
    stateMachine,
    manageLights,
    managePositions,
    manageAnimations,
    animationPlayer,
    controlLights,
    connectDmx,
  });

  return { dmx, stateMachine, controlLights, connectDmx };
}

// Fail at startup, not at the first DB call.
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}
