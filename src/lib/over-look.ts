import { type Item, readItems } from "./layout";
import { FONTS, type FontId } from "./looks";

export const ARRANGES = ["shelves", "strip", "side"] as const;
export interface OverLook {
  arrange: (typeof ARRANGES)[number];
  edge: "left" | "right";
  dark: number;
  size: number;
  shelves: Item[] | null;
  clock: boolean;
  player: boolean;
  hints: boolean;
  light: boolean;
}
export type OverWish = Partial<OverLook>;
export interface OverTheme extends OverWish {
  accent?: string;
  ground?: string;
  font?: FontId;
  corners?: number;
  css?: string;
}

export const OVER: OverLook = {
  arrange: "shelves",
  edge: "left",
  dark: 80,
  size: 100,
  shelves: null,
  clock: true,
  player: true,
  hints: true,
  light: true,
};
export const DARK = { min: 35, max: 95 };
export const SIZE = { min: 70, max: 140 };

export const overOf = (user: OverWish, theme: OverWish | null): OverLook => {
  const { arrange, edge, dark, size, shelves, clock, player, hints, light } = {
    ...OVER,
    ...theme,
    ...user,
  };
  return { arrange, edge, dark, size, shelves, clock, player, hints, light };
};

export const OWN_SHELVES = ["queue", "lists", "liked"];
export function shelvesOf(kept: Item[] | null, more: string[]): Required<Item>[] {
  const known = [...OWN_SHELVES, ...more];
  const first = (kept ?? []).filter(
    (item, i, all) => known.includes(item.id) && all.findIndex((o) => o.id === item.id) === i,
  );
  const rest = known.filter((id) => !first.some((i) => i.id === id));
  return [...first, ...rest.map((id) => ({ id }))].map(({ id, off }: Item) => ({ id, off: !!off }));
}

const HEX = /^#[0-9a-f]{6}$/i;
export function readOver(raw: unknown): OverTheme | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const read: OverTheme = {};
  const within = (v: unknown, { min, max }: { min: number; max: number }) =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.min(max, Math.max(min, Math.round(v)))
      : undefined;
  const put = <K extends keyof OverTheme>(key: K, value: OverTheme[K] | undefined) => {
    if (value !== undefined) read[key] = value;
  };
  put(
    "arrange",
    ARRANGES.find((a) => a === o.arrange),
  );
  put("edge", o.edge === "left" || o.edge === "right" ? o.edge : undefined);
  put("dark", within(o.dark, DARK));
  put("size", within(o.size, SIZE));
  put("corners", within(o.corners, { min: 0, max: 32 }));
  put("shelves", readItems(o.shelves) ?? undefined);
  for (const part of ["clock", "player", "hints", "light"] as const)
    put(part, typeof o[part] === "boolean" ? (o[part] as boolean) : undefined);
  for (const color of ["accent", "ground"] as const)
    put(color, typeof o[color] === "string" && HEX.test(o[color]) ? o[color] : undefined);
  put("font", typeof o.font === "string" && o.font in FONTS ? (o.font as FontId) : undefined);
  if (typeof o.css === "string" && o.css.trim())
    read.css = o.css.slice(0, 30_000).replace(/@import[^;]*;?/gi, "");
  return Object.keys(read).length ? read : null;
}
