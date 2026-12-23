import { DMX_CHANNELS } from "./dmx";
import Light, { LightInput } from "./types/lights";

/**
 *
 * @param lights : a list of lights
 * @returns the next free dmx channel
 */
export const nextFreeChannel = (lights: Light[]): number =>
  Math.min(DMX_CHANNELS, Math.max(0, ...lights.map((l) => l.dmxEnd)) + 1);

/**
 *
 * @param lights
 * @param range
 * @param exceptId
 * @returns Lights whose DMX range overlaps `range`, `exceptId` excluded (the light being edited).
 */
export const overlapping = (
  lights: Light[],
  range: LightInput,
  exceptId?: string,
): Light[] =>
  lights.filter(
    (l) =>
      l.id !== exceptId &&
      l.dmxStart <= range.dmxEnd &&
      l.dmxEnd >= range.dmxStart,
  );

/**
 *
 * @param l : LightInput
 * @returns A boolean, true if the light is valid, false otherwise
 */
export const isValidLight = (l: LightInput): boolean =>
  l.name.trim().length > 0 &&
  Number.isInteger(l.dmxStart) &&
  Number.isInteger(l.dmxEnd) &&
  l.dmxStart >= 1 &&
  l.dmxStart <= l.dmxEnd &&
  l.dmxEnd <= DMX_CHANNELS;
