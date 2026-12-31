import { FONTS, type FontId, type Sing } from "./looks";
import { MOODS } from "./moods";

export type FloatBack = "none" | "haze" | "dark" | "paper" | "color";
export type FloatEdge = "line" | "soft" | "none";

export interface FloatLook {
  font: FontId;
  sing: Sing;
  align: "left" | "center" | "right";
  lines: 1 | 2 | 3;
  back: FloatBack;
  edge: FloatEdge;
  color: string;
  clear: number;
  hide: boolean;
}

const plain: FloatLook = {
  font: "soft",
  sing: "fill",
  align: "center",
  lines: 2,
  back: "none",
  edge: "line",
  color: "cover",
  clear: 1,
  hide: false,
};
export type FloatId =
  "plain" | "karaoke" | "subtitle" | "neon" | "paper" | "note" | "terminal" | "arcade";
export const FLOATS: Record<FloatId, { name: string; look: FloatLook }> = {
  plain: { name: "Plain", look: plain },
  karaoke: {
    name: "Karaoke",
    look: { ...plain, font: "round", sing: "pop", color: "#ffe04a" },
  },
  subtitle: {
    name: "Subtitle",
    look: { ...plain, font: "clear", lines: 1, back: "dark", edge: "none", color: "#ffffff" },
  },
  neon: { name: "Neon", look: { ...plain, font: "fast", sing: "glow", edge: "soft" } },
  paper: {
    name: "Paper",
    look: { ...plain, font: "book", align: "left", back: "paper", edge: "none" },
  },
  note: {
    name: "Love letter",
    look: { ...plain, font: "hand", sing: "glow", back: "haze", edge: "soft" },
  },
  terminal: {
    name: "Terminal",
    look: {
      ...plain,
      font: "code",
      align: "left",
      lines: 3,
      back: "dark",
      edge: "none",
      color: "#7dffa0",
    },
  },
  arcade: {
    name: "Arcade",
    look: { ...plain, font: "pixel", sing: "pop", back: "color", edge: "none" },
  },
};
export const PLAIN = plain;
export const sameFloat = (a: FloatLook, b: FloatLook) =>
  (["font", "sing", "align", "lines", "back", "edge", "color"] as const).every(
    (k) => a[k] === b[k],
  );

export const INKS: [value: string, name: string][] = [
  ["cover", "From the cover"],
  ["#ffffff", "White"],
  ["#ffe04a", "Yellow"],
  ["#7dffa0", "Green"],
  ...MOODS.slice(1).map(([, name, [first]]): [string, string] => [first, name]),
];

export const FLOAT_SIZE = { min: 22, max: 76 };
export const BAR = 44;
export function highOf(look: FloatLook, size: number) {
  const { scale, line } = FONTS[look.font];
  const now = size * scale * line * 2;
  const other = size * scale * 0.5 * 1.42 * (look.lines - 1);
  return Math.ceil(now + other + (look.back === "none" ? 14 : 34) + BAR + 8);
}

export function floatStyle(look: FloatLook, size: number, accent: string) {
  const f = FONTS[look.font];
  return {
    "--size": `${size * f.scale}px`,
    "--f-font": f.family,
    "--f-weight": f.weight,
    "--f-track": `${f.track}em`,
    "--f-line": f.line,
    "--f-stretch": f.stretch ?? "100%",
    "--f-slant": f.italic ? "italic" : "normal",
    "--accent": look.color === "cover" ? accent : look.color,
    "--clear": look.clear,
  };
}
