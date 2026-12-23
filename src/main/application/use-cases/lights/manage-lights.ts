import { isValidLight, overlapping } from "../../../../shared/lights";
import Light, { LightInput } from "../../../../shared/types/lights";
import LightRepository from "../../ports/light.repository";
import ControlLights from "./control-lights";

export default class ManageLights {
  private readonly lightRepository: LightRepository;
  private readonly controlLights: ControlLights;

  constructor(lightRepository: LightRepository, controlLights: ControlLights) {
    this.lightRepository = lightRepository;
    this.controlLights = controlLights;
  }

  list(): Light[] {
    const lights = this.lightRepository.findAll();
    return lights;
  }

  getById(id: string): Light {
    return this.lightRepository.getById(id);
  }

  create(input: LightInput): Light {
    this.check(input);
    const light = this.lightRepository.create(input);
    this.controlLights.prepare(light);
    return light;
  }

  update(light: Light): void {
    this.check(light, light.id);
    const before = this.lightRepository.getById(light.id);
    this.lightRepository.update(light);
    // Only when the channels move: a rename must not bring back a dimmer the user lowered.
    if (before.dmxStart !== light.dmxStart || before.dmxEnd !== light.dmxEnd)
      this.controlLights.prepare(light);
  }

  // exceptId: a light being edited must not overlap itself.
  private check(input: LightInput, exceptId?: string): void {
    if (!isValidLight(input)) throw new Error("Invalid light provided");
    if (overlapping(this.list(), input, exceptId).length > 0)
      throw new Error("Light is overlapping another light dmx range");
  }

  delete(lightId: string): void {
    this.lightRepository.delete(lightId);
  }
}
