import type Light from "./types/lights";

/**
 * Max number of DMX channels
 */
export const DMX_CHANNELS = 512;

/**
 * Offsets from the light's first channel; labels are indexed by the same offset.
 */
export const CHANNEL_LABELS = [
  "Pan",
  "Pan fin",
  "Tilt",
  "Tilt fin",
  "Vitesse pan/tilt",
  "Dimmer",
  "Strobe",
  "Rouge",
  "Vert",
  "Bleu",
  "Blanc",
  "Ambre",
  "UV",
  "Température de couleur",
  "Macro couleur",
  // 231–240 held for 3 s resets the fixture: keep at 0 unless deliberately driven.
  "Programmes",
];

/** Channels a fixture occupies, used to size a new light's DMX range. */
export const FIXTURE_CHANNELS = CHANNEL_LABELS.length;

/**
 * Channel and values
 */
export const CHANNEL = {
  pan: 0,
  panFine: 1,
  tilt: 2,
  tiltFine: 3,
  speed: 4, // 0 = fastest
  // Colors (red…uv) only light up while the dimmer is 1–255.
  dimmer: 5,
  shutter: 6,
  red: 7,
  green: 8,
  blue: 9,
  white: 10,
  amber: 11,
  uv: 12,
  colorTemperature: 13,
  colorMacro: 14,
  program: 15,
};

/** Value the DMX frame holds for a light's channel offset (frame[0] = channel 1). */
export const channelValue = (
  frame: number[],
  light: Light,
  offset: number,
): number => frame[light.dmxStart - 1 + offset] ?? 0;
