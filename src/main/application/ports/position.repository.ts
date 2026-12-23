import {
  LightPosition,
  Position,
  PositionConfig,
  PositionInput,
} from "../../../shared/types/positions";

export default interface PositionRepository {
  findAll(): Position[];
  findAllForLight(lightId: string): LightPosition[];

  findById(positionId: string): Position | undefined;
  findForLight(lightId: string, positionId: string): LightPosition | undefined;

  create(input: PositionInput): Position;
  update(position: Position): void;
  delete(id: string): void;

  saveConfig(lightId: string, positionId: string, config: PositionConfig): void;
}
