import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  LightPosition,
  Position,
  PositionConfig,
  PositionInput,
} from "../../../shared/types/positions";
import PositionRepository from "../../application/ports/position.repository";
import { transaction } from "./sqlite-database";

// The default position comes first everywhere: it is the one the UI preselects.
const ORDER = "ORDER BY p.is_default DESC, p.rowid";
const LIGHT_POSITION_QUERY = `
  SELECT p.id, p.name, p.is_default AS isDefault, lp.pan, lp.tilt FROM positions p
  LEFT JOIN light_positions lp ON lp.position_id = p.id AND lp.light_id = ?`;

export default class SqlitePositionRepository implements PositionRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findAll(): Position[] {
    return (
      this.db
        .prepare(
          `SELECT p.id, p.name, p.is_default AS isDefault FROM positions p ${ORDER}`,
        )
        .all() as unknown as Position[]
    ).map(toPosition);
  }

  findAllForLight(lightId: string): LightPosition[] {
    return (
      this.db
        .prepare(`${LIGHT_POSITION_QUERY} ${ORDER}`)
        .all(lightId) as unknown as LightPosition[]
    ).map(toPosition);
  }

  findById(positionId: string): Position | undefined {
    const row = this.db
      .prepare(
        "SELECT id, name, is_default AS isDefault FROM positions WHERE id = ?",
      )
      .get(positionId) as unknown as Position | undefined;
    return row && toPosition(row);
  }

  findForLight(lightId: string, positionId: string): LightPosition | undefined {
    const row = this.db
      .prepare(`${LIGHT_POSITION_QUERY} WHERE p.id = ?`)
      .get(lightId, positionId) as unknown as LightPosition | undefined;
    return row && toPosition(row);
  }

  create(input: PositionInput): Position {
    const position = { ...input, id: randomUUID() };
    transaction(this.db, () => {
      if (position.isDefault) this.clearDefault(position.id);
      this.db
        .prepare(
          "INSERT INTO positions (id, name, is_default) VALUES (?, ?, ?)",
        )
        .run(position.id, position.name, Number(position.isDefault));
    });
    return position;
  }

  update(position: Position): void {
    transaction(this.db, () => {
      if (position.isDefault) this.clearDefault(position.id);
      const { changes } = this.db
        .prepare("UPDATE positions SET name = ?, is_default = ? WHERE id = ?")
        .run(position.name, Number(position.isDefault), position.id);
      // Throwing rolls back clearDefault: the previous default stays.
      if (changes === 0) throw new Error(`Position not found: ${position.id}`);
    });
  }

  delete(id: string): void {
    this.db.prepare("DELETE FROM positions WHERE id = ?").run(id);
  }

  saveConfig(
    lightId: string,
    positionId: string,
    config: PositionConfig,
  ): void {
    this.db
      .prepare(
        `INSERT INTO light_positions (light_id, position_id, pan, tilt) VALUES (?, ?, ?, ?)
         ON CONFLICT (light_id, position_id) DO UPDATE SET pan = excluded.pan, tilt = excluded.tilt`,
      )
      .run(lightId, positionId, config.pan, config.tilt);
  }

  // Must run before setting the new default: positions_one_default is checked row by row.
  private clearDefault(exceptId: string): void {
    this.db
      .prepare(
        "UPDATE positions SET is_default = 0 WHERE is_default = 1 AND id != ?",
      )
      .run(exceptId);
  }
}

// SQLite has no boolean: is_default comes back as 0/1.
const toPosition = <P extends Position>(p: P): P => ({
  ...p,
  isDefault: !!p.isDefault,
});
