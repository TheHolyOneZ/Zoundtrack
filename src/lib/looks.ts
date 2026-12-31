import type { LyricStyle } from "./ui";

export type Back = "glow" | "melt" | "cover" | "black";
export type Sing = "fill" | "pop" | "glow";
export type FontId =
  "soft" | "clear" | "wide" | "tall" | "book" | "round" | "hand" | "fast" | "code" | "pixel";

export interface Look {
  style: LyricStyle;
  back: Back;
  font: FontId;
  size: number;
  align: "left" | "center";
  sing: Sing;
}

interface Font {
  name: string;
  family: string;
  weight: number;
  track: number;
  scale: number;
  line: number;
  stretch?: string;
  italic?: boolean;
}
const more = '"Noto Sans", "Noto Sans CJK JP", sans-serif';
export const FONTS: Record<FontId, Font> = {
  clear: {
    name: "Clear",
    family: `"Montserrat Variable", ${more}`,
    weight: 640,
    track: -0.018,
    scale: 0.94,
    line: 1.34,
  },
  soft: {
    name: "Soft",
    family: `"Hanken Grotesk Variable", ${more}`,
    weight: 680,
    track: -0.03,
    scale: 1.02,
    line: 1.2,
  },
  wide: {
    name: "Wide",
    family: `"Anybody Variable", ${more}`,
    weight: 780,
    track: -0.02,
    scale: 0.8,
    line: 1.26,
    stretch: "138%",
  },
  tall: {
    name: "Tall",
    family: `"Big Shoulders Variable", ${more}`,
    weight: 780,
    track: -0.004,
    scale: 1.34,
    line: 1.04,
  },
  book: {
    name: "Book",
    family: `"Newsreader Variable", "Noto Serif", "Noto Serif CJK JP", serif`,
    weight: 480,
    track: -0.022,
    scale: 1.12,
    line: 1.18,
  },
  round: {
    name: "Round",
    family: `"Nunito Variable", ${more}`,
    weight: 820,
    track: -0.014,
    scale: 1,
    line: 1.24,
  },
  hand: {
    name: "Hand",
    family: `"Caveat Variable", ${more}`,
    weight: 640,
    track: 0,
    scale: 1.34,
    line: 1.06,
  },
  fast: {
    name: "Fast",
    family: `"Exo 2 Variable", ${more}`,
    weight: 780,
    track: -0.02,
    scale: 1,
    line: 1.18,
    italic: true,
  },
  code: {
    name: "Code",
    family: `"JetBrains Mono Variable", "Noto Sans Mono", monospace`,
    weight: 560,
    track: -0.035,
    scale: 0.86,
    line: 1.36,
  },
  pixel: {
    name: "Pixel",
    family: `"Pixelify Sans Variable", ${more}`,
    weight: 560,
    track: 0,
    scale: 1.02,
    line: 1.2,
  },
};

export type LookId =
  | "night"
  | "melt"
  | "movie"
  | "wide"
  | "story"
  | "neon"
  | "note"
  | "bubble"
  | "terminal"
  | "arcade";

const base = { style: "flow", size: 1, align: "left", sing: "fill" } as const;
export const LOOKS: Record<LookId, { name: string; look: Look }> = {
  night: { name: "Night", look: { ...base, back: "glow", font: "clear" } },
  melt: { name: "Melt", look: { ...base, back: "melt", font: "soft" } },
  movie: {
    name: "Movie",
    look: { ...base, back: "cover", font: "tall", align: "center", size: 1.1 },
  },
  wide: { name: "Billboard", look: { ...base, back: "glow", font: "wide", sing: "pop" } },
  story: { name: "Story", look: { ...base, back: "cover", font: "book" } },
  neon: { name: "Neon", look: { ...base, back: "glow", font: "fast", sing: "glow" } },
  note: { name: "Love letter", look: { ...base, back: "melt", font: "hand", align: "center" } },
  bubble: { name: "Bubble", look: { ...base, back: "melt", font: "round", sing: "pop" } },
  terminal: { name: "Terminal", look: { ...base, back: "black", font: "code" } },
  arcade: { name: "Arcade", look: { ...base, back: "black", font: "pixel", sing: "pop" } },
};

export const sameLook = (a: Look, b: Look) =>
  a.back === b.back &&
  a.font === b.font &&
  a.align === b.align &&
  a.sing === b.sing &&
  Math.abs(a.size - b.size) < 0.01;

export function lookStyle({ font, size }: Look) {
  const f = FONTS[font];
  return {
    "--l-font": f.family,
    "--l-weight": f.weight,
    "--l-track": `${f.track}em`,
    "--l-line": f.line,
    "--l-scale": f.scale * size,
    "--l-stretch": f.stretch ?? "100%",
    "--l-slant": f.italic ? "italic" : "normal",
  };
}
