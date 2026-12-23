import {
  LightPosition,
  Position,
  PositionConfig,
  PositionInput,
} from "../../../../shared/types/positions";
import PositionRepository from "../../ports/position.repository";

export default class ManagePositions {
  private readonly positionRepository: PositionRepository;

  constructor(positionRepository: PositionRepository) {
    this.positionRepository = positionRepository;
  }

  list(): Position[] {
    return this.positionRepository.findAll();
  }

  listByLightId(lightId: string): LightPosition[] {
    return this.positionRepository.findAllForLight(lightId);
  }

  create(input: PositionInput): Position {
    return this.positionRepository.create({
      ...input,
      name: this.checkName(input.name),
    });
  }

  update(position: Position): void {
    this.positionRepository.update({
      ...position,
      name: this.checkName(position.name, position.id),
    });
  }

  // Checked here rather than left to the DB UNIQUE constraint: its SQLite message would reach the UI.
  private checkName(name: string, exceptId?: string): string {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Le nom de la position est obligatoire.");
    if (this.list().some((p) => p.name === trimmed && p.id !== exceptId))
      throw new Error(`« ${trimmed} » existe déjà.`);
    return trimmed;
  }

  delete(id: string): void {
    this.positionRepository.delete(id);
  }

  saveConfigForLight(
    lightId: string,
    positionId: string,
    config: PositionConfig,
  ): void {
    this.positionRepository.saveConfig(lightId, positionId, config);
  }

  setDefaultPosition(positionId: string): void {
    const position = this.positionRepository.findById(positionId);
    if (!position) {
      throw new Error("Can't set empty position to default");
    }
    position.isDefault = true;
    this.update(position);
  }
}
