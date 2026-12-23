import Light, { LightInput } from "../../../shared/types/lights";

export default interface LightRepository {
  findAll(): Light[];

  getById(id: string): Light;

  create(light: LightInput): Light;
  update(light: Light): void;
  delete(id: string): void;
}
