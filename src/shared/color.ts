/**
 * RGB color
 */
export interface RGB {
  r: number;
  g: number;
  b: number;
}

export const ColorsDefault: Record<string, RGB> = {
  black: { r: 0, g: 0, b: 0 },
  red: { r: 255, g: 0, b: 0 },
};

/**
 *
 * @param hex
 * @returns RGB formatted color
 */
export function hexToRgb(hex: string): RGB {
  // Remove the hash if it exists
  let cleanHex = hex.replace(/^#/, "");

  // Handle shorthand formats like #03F -> #0033FF
  if (cleanHex.length === 3) {
    cleanHex = cleanHex
      .split("")
      .map((char) => char + char)
      .join("");
  }

  // Parse into an integer
  const num = parseInt(cleanHex, 16);

  // Extract RGB components using bitwise shifts
  return cleanHex.length === 6
    ? {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255,
      }
    : {
        r: 0,
        g: 0,
        b: 0,
      };
}

/**
 *
 * @param rgb
 * @returns A hex formatted color
 */
export function rgbToHex(rgb: RGB): string {
  return (
    "#" +
    [rgb.r, rgb.g, rgb.b].map((x) => x.toString(16).padStart(2, "0")).join("")
  );
}
