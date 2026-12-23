// node:sqlite rather than better-sqlite3: no native module to rebuild for each Electron version.
import { DatabaseSync } from "node:sqlite";
import { basename } from "node:path";
import { AnimationInput } from "../../../shared/types/animations";

// One schema for every repository: light_positions references both lights and positions.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS lights (
    id        TEXT    PRIMARY KEY,
    name      TEXT    NOT NULL,
    dmx_start INTEGER NOT NULL CHECK (dmx_start BETWEEN 1 AND 512),
    dmx_end   INTEGER NOT NULL CHECK (dmx_end BETWEEN dmx_start AND 512)
  );
  -- Global positions (e.g. "player-1")...
  CREATE TABLE IF NOT EXISTS positions (
    id         TEXT    PRIMARY KEY,
    name       TEXT    NOT NULL UNIQUE,
    is_default INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX IF NOT EXISTS positions_one_default ON positions (is_default) WHERE is_default = 1;
  -- ...whose exact pan/tilt depends on the light.
  CREATE TABLE IF NOT EXISTS light_positions (
    light_id    TEXT    NOT NULL REFERENCES lights(id) ON DELETE CASCADE,
    position_id TEXT    NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
    pan         INTEGER NOT NULL CHECK (pan BETWEEN 0 AND 255),
    tilt        INTEGER NOT NULL CHECK (tilt BETWEEN 0 AND 255),
    PRIMARY KEY (light_id, position_id)
  );
  CREATE TABLE IF NOT EXISTS animations (
    id    TEXT    PRIMARY KEY,
    name  TEXT    NOT NULL,
    loop  INTEGER NOT NULL DEFAULT 1,
    steps TEXT    NOT NULL -- JSON array of Step
  );
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`;

// Default animations, id = file name (fixed: code and tests play them by id).
// Stryker disable all: Vite only accepts literal arguments here, a mutated one breaks every test file.
const SEED_ANIMATIONS = import.meta.glob<AnimationInput>("./seed/*.json", {
  eager: true,
  import: "default",
});
// Stryker restore all

/** Opens the database shared by every Sqlite*Repository. Pass ":memory:" for a throwaway one. */
export function openSqliteDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  // Per connection, and silently ignored inside a transaction: must run first.
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

/**
 * Default animations and neutral position, for a new database only: composition-root decides
 * (tests start from an empty one).
 * The neutral position is the default one; it starts with no pan/tilt: it is calibrated per light in the Positions screen.
 */
export function seedDefaults(db: DatabaseSync): void {
  transaction(db, () => {
    db.exec(
      "INSERT INTO positions (id, name, is_default) VALUES ('neutral', 'Neutre', 1)",
    );
    const insert = db.prepare(
      "INSERT INTO animations (id, name, loop, steps) VALUES (?, ?, ?, ?)",
    );
    for (const [file, a] of Object.entries(SEED_ANIMATIONS))
      insert.run(
        basename(file, ".json"),
        a.name,
        Number(a.loop),
        JSON.stringify(a.steps),
      );
  });
}

export function transaction(db: DatabaseSync, run: () => void): void {
  db.exec("BEGIN");
  try {
    run();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
