/** A global position (e.g. "player-1"), shared by every light. */
export type Position = { id: string; name: string; isDefault: boolean };

export type PositionInput = Omit<Position, "id">;
/** Pan/tilt of a position for one light. */
export type PositionConfig = { pan: number; tilt: number };

/** A position as seen from one light: its config, or null pan/tilt when not set for that light yet. */
export type LightPosition = Position & {
  pan: number | null;
  tilt: number | null;
};
