import { fromPixels, NEUTRAL, type Palette, toLab } from "./palette";

const COLORS = {
  ember: ["Ember", "#ff7a3c", "#c2185b", "#4b2276"],
  honey: ["Honey", "#ffb52e", "#c4571b", "#6b2f12"],
  acid: ["Acid", "#b9f23a", "#1fbf75", "#0f5f6b"],
  mint: ["Mint", "#6fe0a8", "#1f8f88", "#1d4f8a"],
  ocean: ["Ocean", "#22a7ff", "#14cbb8", "#2743b8"],
  ice: ["Ice", "#a9d4ff", "#6fa3dc", "#7a86c9"],
  violet: ["Violet", "#8d5bff", "#ff4fd8", "#2f39c9"],
  rose: ["Rose", "#ff8fb0", "#c86fa0", "#7a62b8"],
  cherry: ["Cherry", "#ff3350", "#b3134f", "#ff9a7a"],
  silver: ["Silver", "#dcdce0", "#8c8c94", "#55555e"],
} as const;

export type MoodId = "cover" | keyof typeof COLORS;

const lab = (hex: string) =>
  toLab(
    [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ],
  );

const threes = new Map<string, Palette>();
export function colorPalette(colors: readonly string[]): Palette {
  const key = colors.join();
  const known = threes.get(key);
  if (known) return known;
  const pixels = colors.flatMap((c, i) => Array.from({ length: [300, 120, 90][i] }, () => lab(c)));
  const palette = fromPixels(pixels);
  if (threes.size > 60) threes.clear();
  threes.set(key, palette);
  return palette;
}

const made = new Map<MoodId, Palette>();
export function moodPalette(id: MoodId): Palette | null {
  if (id === "cover") return null;
  const known = made.get(id);
  if (known) return known;
  const colors = COLORS[id]?.slice(1) as string[] | undefined;
  if (!colors) return NEUTRAL;
  const palette = colorPalette(colors);
  made.set(id, palette);
  return palette;
}

export const MOODS: [id: MoodId, name: string, colors: readonly string[]][] = [
  ["cover", "Cover", []],
  ...(Object.keys(COLORS) as (keyof typeof COLORS)[]).map(
    (id): [MoodId, string, readonly string[]] => [id, COLORS[id][0], COLORS[id].slice(1)],
  ),
];

const pictures = new Map<string, string>();
export function moodPicture(id: MoodId): string | null {
  return id === "cover" || !COLORS[id] ? null : colorPicture(COLORS[id].slice(1));
}

export function colorPicture(colors: readonly string[]): string | null {
  const key = colors.join();
  const known = pictures.get(key);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const [first, second, third] = colors;
  g.fillStyle = first;
  g.fillRect(0, 0, 96, 96);
  for (const [color, x, y, r] of [
    [second, 82, 22, 56],
    [third, 18, 84, 62],
  ] as const) {
    const cloud = g.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(0, color);
    cloud.addColorStop(1, `${color}00`);
    g.fillStyle = cloud;
    g.fillRect(0, 0, 96, 96);
  }
  const made = canvas.toDataURL();
  if (pictures.size > 60) pictures.clear();
  pictures.set(key, made);
  return made;
}
