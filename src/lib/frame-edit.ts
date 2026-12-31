import { type Box, crooked, type Frame, namesIn, readFrame, tracks } from "./frame";

type Way = "columns" | "rows";
const gridOf = (f: Frame) => f.areas.map((l) => l.split(" "));

function whole(frame: Frame, grid: string[][], more: Partial<Frame> = {}): Frame | null {
  const areas = grid.map((r) => r.join(" "));
  const left = new Set(namesIn(areas));
  const boxes = Object.fromEntries(
    Object.entries({ ...frame.boxes, ...more.boxes }).filter(([n]) => left.has(n)),
  );
  try {
    return readFrame({ ...frame, ...more, areas, boxes });
  } catch {
    return null;
  }
}

function mend(grid: string[][], name: string) {
  const at = grid.flatMap((row, y) => row.flatMap((n, x) => (n === name ? [[x, y]] : [])));
  let best: [number, number, number, number, number] | null = null;
  for (const [x0, y0] of at)
    for (const [x1, y1] of at) {
      if (x1 < x0 || y1 < y0) continue;
      const size = (x1 - x0 + 1) * (y1 - y0 + 1);
      if (best && size <= best[4]) continue;
      let full = true;
      for (let y = y0; y <= y1 && full; y++)
        for (let x = x0; x <= x1; x++) if (grid[y][x] !== name) full = false;
      if (full) best = [x0, y0, x1, y1, size];
    }
  if (!best) return;
  const [x0, y0, x1, y1] = best;
  for (const [x, y] of at) if (x < x0 || x > x1 || y < y0 || y > y1) grid[y][x] = ".";
}

export function paint(frame: Frame, name: string, from: [number, number], to: [number, number]) {
  const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
  const [y0, y1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
  const grid = gridOf(frame).map((row, y) =>
    row.map((n, x) => {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return name;
      return n === name ? "." : n;
    }),
  );
  for (const other of namesIn(frame.areas)) if (other !== name) mend(grid, other);
  return whole(frame, grid);
}

export function addTrack(frame: Frame, way: Way): Frame | null {
  const sizes = tracks(frame[way]);
  if (sizes.length >= (way === "columns" ? 8 : 10)) return null;
  const grid = gridOf(frame);
  if (way === "columns") for (const row of grid) row.push(row[row.length - 1]);
  else grid.push([...grid[grid.length - 1]]);
  const size = way === "columns" ? "200px" : "72px";
  return whole(frame, grid, { [way]: [...sizes, size].join(" ") });
}
export function dropTrack(frame: Frame, way: Way, at: number): Frame | null {
  const sizes = tracks(frame[way]);
  if (sizes.length < 2) return null;
  const grid = gridOf(frame);
  const less = way === "columns" ? grid.map((r) => r.toSpliced(at, 1)) : grid.toSpliced(at, 1);
  return whole(frame, less, { [way]: sizes.toSpliced(at, 1).join(" ") });
}
export function resize(frame: Frame, way: Way, at: number, size: string): Frame | null {
  const sizes = tracks(frame[way]).with(at, size.trim() || "1fr");
  return whole(frame, gridOf(frame), { [way]: sizes.join(" ") });
}

export function addBox(frame: Frame): [Frame, string] | null {
  const name = "abcdefghijklmnopqrstuvwxyz"
    .split("")
    .map((c) => `box-${c}`)
    .find((n) => !(n in frame.boxes));
  if (!name) return null;
  let base: Frame | null = frame;
  let grid = gridOf(frame);
  if (!grid.some((r) => r.includes("."))) {
    base = addTrack(frame, "rows");
    if (!base) return null;
    grid = gridOf(base);
    grid[grid.length - 1] = grid[0].map(() => ".");
    for (const n of namesIn(base.areas)) mend(grid, n);
  }
  const y = grid.findIndex((r) => r.includes("."));
  grid[y][grid[y].indexOf(".")] = name;
  if (crooked(grid.map((r) => r.join(" ")))) return null;
  const box: Box = { parts: [], way: "row", look: "pane", align: "start", gap: 12, pad: 12 };
  const made = whole(base, grid, { boxes: { ...base.boxes, [name]: box } });
  return made && [made, name];
}
export function setBox(frame: Frame, name: string, values: Partial<Box>): Frame | null {
  return whole(frame, gridOf(frame), {
    boxes: { ...frame.boxes, [name]: { ...frame.boxes[name], ...values } },
  });
}
