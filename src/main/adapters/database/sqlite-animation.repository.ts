import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import Animation, { AnimationInput } from "../../../shared/types/animations";
import AnimationRepository from "../../application/ports/animation.repository";

type AnimationRow = { id: string; name: string; loop: number; steps: string };

export default class SqliteAnimationRepository implements AnimationRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findAll(): Animation[] {
    return (
      this.db
        .prepare("SELECT id, name, loop, steps FROM animations ORDER BY rowid")
        .all() as unknown as AnimationRow[]
    ).map(toAnimation);
  }

  findById(id: string): Animation | undefined {
    const row = this.db
      .prepare("SELECT id, name, loop, steps FROM animations WHERE id = ?")
      .get(id) as unknown as AnimationRow | undefined;
    return row && toAnimation(row);
  }

  create(input: AnimationInput): Animation {
    const animation = { ...input, id: randomUUID() };
    this.db
      .prepare(
        "INSERT INTO animations (id, name, loop, steps) VALUES (?, ?, ?, ?)",
      )
      .run(
        animation.id,
        animation.name,
        Number(animation.loop),
        JSON.stringify(animation.steps),
      );
    return animation;
  }

  update(animation: Animation): void {
    const { changes } = this.db
      .prepare(
        "UPDATE animations SET name = ?, loop = ?, steps = ? WHERE id = ?",
      )
      .run(
        animation.name,
        Number(animation.loop),
        JSON.stringify(animation.steps),
        animation.id,
      );
    if (changes === 0) throw new Error(`Animation not found: ${animation.id}`);
  }

  delete(id: string): void {
    this.db.prepare("DELETE FROM animations WHERE id = ?").run(id);
  }
}

const toAnimation = (r: AnimationRow): Animation => ({
  id: r.id,
  name: r.name,
  loop: r.loop === 1,
  steps: JSON.parse(r.steps),
});
