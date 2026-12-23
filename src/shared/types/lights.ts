/**
 * Interface representing a light
 */
export default interface Light {
  id: string; // UUID
  name: string;
  dmxStart: number;
  dmxEnd: number;
}

/**
 * Light DTO
 */
export type LightInput = Omit<Light, "id">;
