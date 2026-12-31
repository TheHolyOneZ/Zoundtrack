import { type Frame, readFrame } from "./frame";
import { type Layout, readLayout } from "./layout";
import { FONTS, type FontId, LOOKS, type Look, type LookId } from "./looks";
import { type OverTheme, readOver } from "./over-look";
import { contrast, css, type Lab, type Rgb, toLab, toRgb } from "./palette";
import type { ThemeId } from "./ui";

export interface OwnTheme {
  zoundtrack: 1;
  kind: "theme";
  id: string;
  name: string;
  by: string;
  base: ThemeId;
  colors: [string, string, string] | null;
  ground: string | null;
  corners: number | null;
  font: FontId | null;
  picture: Picture | null;
  look: Look | null;
  layout: Layout | null;
  frame: Frame | null;
  overlay: OverTheme | null;
  css: string;
}
interface Picture {
  src: string;
  veil: number;
  bright: number;
  blur: number;
}

interface Base {
  light?: boolean;
  corners?: boolean;
  ground?: boolean;
  picture?: boolean;
  glass?: boolean;
  paints?: boolean;
}
export const BASES: Record<ThemeId, Base> = {
  room: { corners: true, ground: true, picture: true, glass: true },
  notch: { corners: true, ground: true, picture: true },
  cinema: { corners: true },
  neon: { corners: true, picture: true, paints: true },
  blocks: { corners: true, ground: true, picture: true },
  receiver: { corners: true, paints: true },
  amp: { light: true, ground: true, paints: true },
  terminal: { ground: true },
  arcade: { paints: true },
  print: { light: true, corners: true, ground: true },
  gazette: { light: true, corners: true, ground: true },
  device: { light: true, corners: true, ground: true, paints: true },
};

export const HEX = /^#[0-9a-f]{6}$/i;
const PICTURE = /^data:image\/(png|jpeg|webp|avif);base64,[A-Za-z0-9+/=]+$/;
const MOST = 3_000_000;

export const rgbOf = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
export const hexOf = (rgb: Rgb) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

export const slugOf = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export const blank = (base: ThemeId): OwnTheme => ({
  zoundtrack: 1,
  kind: "theme",
  id: "",
  name: "",
  by: "",
  base,
  colors: null,
  ground: null,
  corners: null,
  font: null,
  picture: null,
  look: null,
  layout: null,
  frame: null,
  overlay: null,
  css: "",
});

const number = (v: unknown, min: number, max: number, usual: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : usual;
const text = (v: unknown, most: number) => (typeof v === "string" ? v.slice(0, most) : "");
const one = <T extends string>(v: unknown, all: readonly T[]): T | null =>
  all.includes(v as T) ? (v as T) : null;

function lookOf(v: unknown): Look | null {
  if (typeof v === "string") return LOOKS[v as LookId]?.look ?? null;
  if (!v || typeof v !== "object") return null;
  const l = v as Record<string, unknown>;
  const font = one(l.font, Object.keys(FONTS) as FontId[]);
  const back = one(l.back, ["glow", "melt", "cover", "black"] as const);
  if (!font || !back) return null;
  return {
    font,
    back,
    style: one(l.style, ["flow", "line", "drift", "along"] as const) ?? "flow",
    align: one(l.align, ["left", "center"] as const) ?? "left",
    sing: one(l.sing, ["fill", "pop", "glow"] as const) ?? "fill",
    size: number(l.size, 0.6, 1.6, 1),
  };
}

export function readTheme(source: string | object): OwnTheme {
  let raw: Record<string, unknown>;
  try {
    raw = typeof source === "string" ? JSON.parse(source) : source;
  } catch {
    throw new Error("This file is not a theme, or it has a mistake in it.");
  }
  if (raw?.kind !== "theme") throw new Error("This file is not a Zoundtrack theme.");
  if (raw.zoundtrack !== 1) throw new Error("This theme needs a newer Zoundtrack.");
  const base = one(raw.base, Object.keys(BASES) as ThemeId[]);
  if (!base) throw new Error("The theme does not say which look it is made from.");
  const name = text(raw.name, 40).trim() || "Without a name";
  const colors = Array.isArray(raw.colors) ? raw.colors.filter((c) => HEX.test(c)) : [];
  const p = raw.picture as Record<string, unknown> | null;
  const src = typeof p?.src === "string" && p.src.length < MOST && PICTURE.test(p.src) ? p.src : "";
  return {
    ...blank(base),
    id: slugOf(text(raw.id, 48)) || slugOf(name) || "theme",
    name,
    by: text(raw.by, 40).trim(),
    colors: colors.length === 3 ? (colors as OwnTheme["colors"]) : null,
    ground: typeof raw.ground === "string" && HEX.test(raw.ground) ? raw.ground : null,
    corners:
      raw.corners === null || raw.corners === undefined ? null : number(raw.corners, 0, 32, 12),
    font: one(raw.font, Object.keys(FONTS) as FontId[]),
    picture: src
      ? {
          src,
          veil: number(p?.veil, 0, 100, 30),
          bright: number(p?.bright, 0, 1, 1),
          blur: number(p?.blur, 0, 60, 0),
        }
      : null,
    look: lookOf(raw.look),
    layout: readLayout(raw.layout),
    frame: raw.frame ? readFrame(raw.frame) : null,
    overlay: readOver(raw.overlay),
    css: text(raw.css, 60_000),
  };
}

const at = (c: Lab, L: number, chroma = 1): Rgb => toRgb({ L, a: c.a * chroma, b: c.b * chroma });

export function grounds(hex: string, light = false) {
  const own = toLab(rgbOf(hex));
  const color = Math.hypot(own.a, own.b);
  const calm = color > 0.09 ? 0.09 / color : 1;
  const c = { L: own.L, a: own.a * calm, b: own.b * calm };
  const L = light ? Math.min(0.985, Math.max(0.86, c.L)) : Math.min(0.3, Math.max(0, c.L));
  const ground = at(c, L);
  const raised = at(c, light ? Math.min(1, L + 0.03) : L + 0.085);
  const ink = (from: number, least: number, chroma: number) => {
    let now = from;
    for (let i = 0; i < 60; i++) {
      const rgb = at(c, now, chroma);
      if (Math.min(contrast(rgb, ground), contrast(rgb, raised)) >= least) return rgb;
      now += light ? -0.01 : 0.01;
    }
    return light ? ([0, 0, 0] as Rgb) : ([1, 1, 1] as Rgb);
  };
  return {
    ground,
    raised,
    text: ink(light ? 0.24 : 0.96, 11, 0.4),
    text2: ink(light ? 0.42 : 0.8, 6.5, 0.7),
    text3: ink(light ? 0.52 : 0.68, 4.6, 0.8),
  };
}

export function veilOf({ veil, bright }: Picture, glass = false) {
  const most = glass ? 0.52 : 0.27;
  const least = bright > most ? 1 - most / bright : 0;
  return Math.round((least + (1 - least) * (veil / 100)) * 100);
}

export function sheet(theme: OwnTheme): string {
  const base = BASES[theme.base];
  const set: Record<string, string> = {};
  if (theme.ground && base.ground) {
    const g = grounds(theme.ground, base.light);
    const [ground, raised] = [css(g.ground), css(g.raised)];
    for (const name of ["--bg", "--ground", "--page", "--paper", "--under"]) set[name] = ground;
    set["--raised"] = raised;
    set["--pane"] = raised;
    set["--face"] = raised;
    set["--text"] = css(g.text);
    set["--text-2"] = css(g.text2);
    set["--text-3"] = css(g.text3);
  }
  if (theme.corners !== null && base.corners) {
    set["--r-pane"] = `${theme.corners}px`;
    set["--r-control"] = `${Math.round(theme.corners * 0.62)}px`;
    set["--r-btn"] = `${Math.round(theme.corners * 0.7)}px`;
    set["--r-cover"] = `${Math.round(theme.corners * 0.55)}px`;
    set["--r-small"] = `${Math.round(theme.corners * 0.4)}px`;
    set["--r-line"] = `${Math.round(theme.corners * 0.7)}px`;
  }
  if (theme.font) {
    const { family, scale } = FONTS[theme.font];
    for (const name of ["--font", "--wide", "--tall", "--big"]) set[name] = family;
    const size = 1 + (scale - 1) * 0.55;
    for (const [name, px] of [
      ["--fs-xs", 11.5],
      ["--fs-sm", 12.5],
      ["--fs-md", 13.5],
      ["--fs-lg", 16],
    ] as const)
      set[name] = `${(px * size).toFixed(2)}px`;
  }
  if (theme.picture && base.picture) {
    set["--veil"] = theme.ground && base.ground ? set["--ground"] : "#0d0c0f";
    for (const name of ["--bg", "--ground", "--page"]) set[name] = "transparent";
    set["--picture"] = `url("${theme.picture.src}")`;
    set["--picture-veil"] = `${veilOf(theme.picture, base.glass)}%`;
    set["--picture-blur"] = `${theme.picture.blur}px`;
  }
  const lines = Object.entries(set).map(([k, v]) => `  ${k}: ${v};`);
  const rule = lines.length ? `:root[data-own] {\n${lines.join("\n")}\n}\n` : "";
  return `${rule}${theme.css}`;
}

export const hasPicture = (theme: OwnTheme) => !!theme.picture && !!BASES[theme.base].picture;
