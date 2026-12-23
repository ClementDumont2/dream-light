import { hexToRgb, rgbToHex } from "../../../../shared/color";
import { Action, ActionType } from "../../../../shared/types/animations";

// Editor blocks: one per action type, plus "par" (a group whose actions run together).
export type BlockType = ActionType | "par";
type Kind = "num" | "color" | "pos" | "none";
type BlockDef = {
  cat: Cat;
  label: string;
  unit: string;
  kind: Kind;
  min?: number;
  max?: number;
};

// One colour per category, each carries a meaning: movement, light, time, control.
export type Cat = "move" | "light" | "time" | "ctrl";
export const CATS: Record<Cat, string> = {
  move: "Mouvement",
  light: "Lumière",
  time: "Temps",
  ctrl: "Contrôle",
};

// Pan/tilt are absolute DMX values (the model has no relative move).
export const BLOCKS: Record<BlockType, BlockDef> = {
  [ActionType.SetPan]: {
    cat: "move",
    label: "Placer le pan à",
    unit: "",
    kind: "num",
    min: 0,
    max: 255,
  },
  [ActionType.SetTilt]: {
    cat: "move",
    label: "Placer le tilt à",
    unit: "",
    kind: "num",
    min: 0,
    max: 255,
  },
  [ActionType.GoToPosition]: {
    cat: "move",
    label: "Aller à",
    unit: "",
    kind: "pos",
  },
  [ActionType.SetColor]: {
    cat: "light",
    label: "Afficher la couleur",
    unit: "",
    kind: "color",
  },
  [ActionType.SetDimmer]: {
    cat: "light",
    label: "Intensité à",
    unit: "%",
    kind: "num",
    min: 0,
    max: 100,
  },
  [ActionType.Wait]: {
    cat: "time",
    label: "Attendre",
    unit: "secondes",
    kind: "num",
    min: 0,
  },
  par: { cat: "ctrl", label: "En même temps", unit: "", kind: "none" },
};

export const isBlockType = (v: string): v is BlockType => v in BLOCKS;

/** Palette defaults, in the units the light expects (see displayValue for what the user sees). */
export function newAction(type: ActionType, positionId = ""): Action {
  switch (type) {
    case ActionType.SetPan:
      return { type, data: 128 };
    case ActionType.SetTilt:
      return { type, data: 128 };
    case ActionType.GoToPosition:
      return { type, data: positionId };
    case ActionType.SetColor:
      return { type, data: { r: 255, g: 69, b: 58 } };
    case ActionType.SetDimmer:
      return { type, data: 1 };
    case ActionType.Wait:
      return { type, data: 1000 };
  }
}

/** Action data → what the input shows: % for the dimmer, seconds for waits, hex for colours. */
export function displayValue(a: Action): string | number {
  switch (a.type) {
    case ActionType.SetDimmer:
      return Math.round(a.data * 100);
    case ActionType.Wait:
      return a.data / 1000;
    case ActionType.SetColor:
      return a.resetColor || !a.data ? "#000000" : rgbToHex(a.data);
    default:
      return a.data;
  }
}

/** Input value → a new action, clamped to what the light accepts. */
export function withValue(a: Action, v: string): Action {
  const n = Number(v);
  const clamp = (min: number, max: number): number =>
    Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
  switch (a.type) {
    case ActionType.SetPan:
    case ActionType.SetTilt:
      return { ...a, data: Math.round(clamp(0, 255)) };
    case ActionType.SetDimmer:
      return { ...a, data: clamp(0, 100) / 100 };
    case ActionType.Wait:
      return { ...a, data: Math.round(clamp(0, 3600) * 1000) };
    case ActionType.SetColor:
      return { type: a.type, data: hexToRgb(v) };
    case ActionType.GoToPosition:
      return { ...a, data: v };
  }
}

/** Only waits take time; parallel actions overlap. */
export function stepSeconds(actions: Action[], par: boolean): number {
  const waits = actions.map((a) =>
    a.type === ActionType.Wait ? a.data / 1000 : 0,
  );
  return par ? Math.max(0, ...waits) : waits.reduce((s, w) => s + w, 0);
}
