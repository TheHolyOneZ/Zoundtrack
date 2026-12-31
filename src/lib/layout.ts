export interface Item {
  id: string;
  off?: boolean;
}
export interface Layout {
  home: Item[] | null;
  tools: Item[] | null;
  places: Item[] | null;
  side: "left" | "right" | null;
  wide: number | null;
}
export type Part = "home" | "tools" | "places";
export const USUAL: Layout = { home: null, tools: null, places: null, side: null, wide: null };
export const WIDE = { min: 240, max: 520 };

export const KNOWN: Record<Part, readonly Item[]> = {
  home: [
    { id: "stage" },
    { id: "crate" },
    { id: "playlists", off: true },
    { id: "mixes", off: true },
    { id: "fresh" },
    { id: "memories" },
    { id: "lately" },
  ],
  tools: [
    { id: "shuffle" },
    { id: "repeat" },
    { id: "equalizer" },
    { id: "lyrics" },
    { id: "queue" },
    { id: "mini", off: true },
    { id: "words", off: true },
    { id: "more" },
    { id: "volume" },
  ],
  places: [
    { id: "home" },
    { id: "library" },
    { id: "liked" },
    { id: "files", off: true },
    { id: "folders", off: true },
    { id: "mixes", off: true },
    { id: "listening", off: true },
    { id: "extensions", off: true },
    { id: "help", off: true },
    { id: "settings" },
  ],
};
export const LOCKED = new Set(["settings"]);

export function arrange(part: Part, kept: Item[] | null, more: readonly Item[] = []): Item[] {
  const usual = [...KNOWN[part]];
  const end = part === "places" ? usual.length - 1 : usual.length;
  usual.splice(end, 0, ...more);
  const known = new Map(usual.map((i) => [i.id, i]));
  const seen = new Set<string>();
  const list = (kept ?? []).flatMap(({ id, off }): Item[] => {
    if (!known.has(id) || seen.has(id)) return [];
    seen.add(id);
    return [{ id, off: !LOCKED.has(id) && !!off }];
  });
  usual.forEach(({ id, off }, i) => {
    if (seen.has(id)) return;
    seen.add(id);
    const before = usual.slice(0, i).findLast((u) => list.some((l) => l.id === u.id));
    const at = before ? list.findIndex((l) => l.id === before.id) + 1 : 0;
    list.splice(at, 0, { id, off: !!off });
  });
  return list;
}

export const together = (user: Layout, theme: Partial<Layout> | null): Layout => ({
  home: user.home ?? theme?.home ?? null,
  tools: user.tools ?? theme?.tools ?? null,
  places: user.places ?? theme?.places ?? null,
  side: user.side ?? theme?.side ?? null,
  wide: user.wide ?? theme?.wide ?? null,
});

export function readItems(v: unknown): Item[] | null {
  if (!Array.isArray(v)) return null;
  const list = v.slice(0, 60).flatMap((x): Item[] => {
    if (typeof x === "string") return [{ id: x.slice(0, 80) }];
    const i = x as Item | null;
    return typeof i?.id === "string" ? [{ id: i.id.slice(0, 80), off: !!i.off }] : [];
  });
  return list.length ? list : null;
}
export function readLayout(raw: unknown): Layout | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  const read: Layout = {
    home: readItems(l.home),
    tools: readItems(l.tools),
    places: readItems(l.places),
    side: l.side === "left" || l.side === "right" ? l.side : null,
    wide:
      typeof l.wide === "number" && Number.isFinite(l.wide)
        ? Math.min(WIDE.max, Math.max(WIDE.min, Math.round(l.wide)))
        : null,
  };
  return Object.values(read).some((v) => v !== null) ? read : null;
}
