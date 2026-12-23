import { ColorsDefault, RGB } from "../../../../shared/color";
import { CHANNEL, channelValue } from "../../../../shared/dmx";
import Light from "../../../../shared/types/lights";
import { PositionConfig } from "../../../../shared/types/positions";
import { DmxState } from "../../../../shared/api";
import Dmx from "../../ports/dmx";
import LightRepository from "../../ports/light.repository";
import PositionRepository from "../../ports/position.repository";

// Pan/tilt smoothing (0 = fastest, jerky moves).
const PAN_TILT_SPEED = 50;

/**
 * Use case that controls lights movement
 */
export default class ControlLights {
  private readonly dmx: Dmx;
  private readonly lightRepository: LightRepository;
  private readonly positionRepository: PositionRepository;

  constructor(
    dmx: Dmx,
    lightRepository: LightRepository,
    positionRepository: PositionRepository,
  ) {
    this.dmx = dmx;
    this.lightRepository = lightRepository;
    this.positionRepository = positionRepository;
  }

  /** Writes channels relative to the light's first DMX channel (offset 0 = dmxStart). */
  private write(light: Light, offsets: Record<number, number>): void {
    const span = light.dmxEnd - light.dmxStart + 1;
    const record: Record<number, number> = {};
    for (const [offset, value] of Object.entries(offsets)) {
      if (Number(offset) >= span) {
        throw new Error(`${offset} channel out of ${light.name} boundaries`);
      }
      record[light.dmxStart + Number(offset)] = value;
    }
    this.dmx.update(record);
  }

  /** Startup values for a light: smoothed pan/tilt, dimmer up so a color shows at once. */
  prepare(light: Light): void {
    this.tryWrite(light, {
      [CHANNEL.speed]: PAN_TILT_SPEED,
      [CHANNEL.dimmer]: 255,
    });
  }

  prepareAll(): void {
    this.lightRepository.findAll().forEach((light) => this.prepare(light));
  }

  /** On quit: dimmers to 0 so no light stays on. Pan/tilt are left alone: moving every fixture would surprise. */
  turnOffAll(): void {
    this.lightRepository
      .findAll()
      .forEach((light) => this.tryWrite(light, { [CHANNEL.dimmer]: 0 }));
  }

  // A light narrower than the fixture makes write() throw: it must not keep the others dark,
  // nor fail its own creation once it is already saved.
  private tryWrite(light: Light, offsets: Record<number, number>): void {
    try {
      this.write(light, offsets);
    } catch (e) {
      console.error(e);
    }
  }

  setColor(lightId: string, color: RGB): void {
    const light = this.lightRepository.getById(lightId);
    const isDimmerOff =
      channelValue(this.dmx.getChannels(), light, CHANNEL.dimmer) === 0;

    this.write(light, {
      [CHANNEL.red]: Math.max(0, color.r),
      [CHANNEL.green]: Math.max(0, color.g),
      [CHANNEL.blue]: Math.max(0, color.b),
      ...(isDimmerOff ? { [CHANNEL.dimmer]: 255 } : {}),
    });
  }

  setPan(lightId: string, pan: number): void {
    const light = this.lightRepository.getById(lightId);
    this.write(light, { [CHANNEL.pan]: pan });
  }

  setTilt(lightId: string, tilt: number): void {
    const light = this.lightRepository.getById(lightId);
    this.write(light, { [CHANNEL.tilt]: tilt });
  }

  /** `level` is a ratio, 0 = off, 1 = full: the gamepad trigger and the animation blocks (%) both give one. */
  setDimmer(lightId: string, level: number): void {
    const light = this.lightRepository.getById(lightId);
    this.write(light, { [CHANNEL.dimmer]: Math.round(level * 255) });
  }

  /** What the DMX interface is sending right now, for the renderer's live previews. */
  getDmxState(): DmxState {
    return {
      connected: this.dmx.isRunning(),
      channels: this.dmx.getChannels(),
    };
  }

  /** Pan/tilt the DMX interface is currently sending for this light. */
  getCurrentPanAndTilt(lightId: string): PositionConfig {
    const base = this.lightRepository.getById(lightId).dmxStart - 1;
    const channels = this.dmx.getChannels();
    return {
      pan: channels[base + CHANNEL.pan],
      tilt: channels[base + CHANNEL.tilt],
    };
  }

  resetColor(lightId: string): void {
    this.setColor(lightId, ColorsDefault["black"]);
    this.setDimmer(lightId, 0);
  }

  goToPosition(lightId: string, positionId: string): void {
    const position = this.positionRepository.findForLight(lightId, positionId);
    // null = position not set for this light yet. No range check: the DB CHECK keeps pan/tilt in 0–255.
    if (!position || position.pan === null || position.tilt === null) {
      throw new Error("Undefined position for this light");
    }
    this.setPan(lightId, position.pan);
    this.setTilt(lightId, position.tilt);
  }

  /** Back to the default (neutral) position. No default, or not calibrated for this light: stays put. */
  goToDefaultPosition(lightId: string): void {
    const neutral = this.positionRepository.findAll().find((p) => p.isDefault);
    const position =
      neutral && this.positionRepository.findForLight(lightId, neutral.id);
    if (position?.pan == null || position.tilt == null) return;
    this.setPan(lightId, position.pan);
    this.setTilt(lightId, position.tilt);
  }
}
