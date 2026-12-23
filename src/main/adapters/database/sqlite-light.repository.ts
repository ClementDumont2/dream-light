import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import Light, { LightInput } from "../../../shared/types/lights";
import LightRepository from "../../application/ports/light.repository";

const COLUMNS = "id, name, dmx_start AS dmxStart, dmx_end AS dmxEnd";

export default class SqliteLightRepository implements LightRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findAll(): Light[] {
    return this.db
      .prepare(`SELECT ${COLUMNS} FROM lights ORDER BY rowid`)
      .all() as unknown as Light[];
  }

  getById(id: string): Light {
    const light = this.db
      .prepare(`SELECT ${COLUMNS} FROM lights WHERE id = ?`)
      .get(id) as unknown as Light | undefined;
    if (!light) throw new Error(`Light not found: ${id}`);
    return light;
  }

  create(input: LightInput): Light {
    const light = { ...input, id: randomUUID() };
    this.db
      .prepare(
        "INSERT INTO lights (id, name, dmx_start, dmx_end) VALUES (?, ?, ?, ?)",
      )
      .run(light.id, light.name, light.dmxStart, light.dmxEnd);
    return light;
  }

  update(light: Light): void {
    const { changes } = this.db
      .prepare(
        "UPDATE lights SET name = ?, dmx_start = ?, dmx_end = ? WHERE id = ?",
      )
      .run(light.name, light.dmxStart, light.dmxEnd, light.id);
    if (changes === 0) throw new Error(`Light not found: ${light.id}`);
  }

  delete(id: string): void {
    this.db.prepare("DELETE FROM lights WHERE id = ?").run(id);
  }
}
