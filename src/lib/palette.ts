import { picture } from "./picture";

export interface Palette {
  lights: [string, string, string];
  glow: string;
  accent: string;
  ink: string;
  second: string;
}

export type Rgb = [number, number, number];
export interface Lab {
  L: number;
  a: number;
  b: number;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLab([r, g, b]: Rgb): Lab {
  const [x, y, z] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function linear({ L, a, b }: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function toRgb(lab: Lab): Rgb {
  let k = 1;
  for (let i = 0; i < 20; i++) {
    const c = linear({ L: lab.L, a: lab.a * k, b: lab.b * k });
    if (c.every((v) => v >= -0.0005 && v <= 1.0005)) break;
    k *= 0.92;
  }
  const c = linear({ L: lab.L, a: lab.a * k, b: lab.b * k });
  return c.map((v) => toGamma(Math.min(1, Math.max(0, v)))) as Rgb;
}

export const css = (rgb: Rgb) => `rgb(${rgb.map((v) => Math.round(v * 255)).join(" ")})`;
const chroma = (c: Lab) => Math.hypot(c.a, c.b);

export function reshape(c: Lab, min: number, max: number, most: number): Lab {
  const now = chroma(c);
  const k = now > most ? most / now : 1;
  return { L: Math.min(max, Math.max(min, c.L)), a: c.a * k, b: c.b * k };
}

export function contrast(x: Rgb, y: Rgb) {
  const light = (c: Rgb) =>
    0.2126 * toLinear(c[0]) + 0.7152 * toLinear(c[1]) + 0.0722 * toLinear(c[2]);
  const [a, b] = [light(x), light(y)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

interface Group extends Lab {
  share: number;
}

export function groups(pixels: Lab[], count = 6): Group[] {
  if (pixels.length === 0) return [];
  const sorted = [...pixels].sort((p, q) => p.L - q.L);
  let centers: Lab[] = Array.from({ length: count }, (_, i) => ({
    ...sorted[Math.floor(((i + 0.5) / count) * sorted.length)],
  }));
  let sizes: number[] = [];
  for (let round = 0; round < 10; round++) {
    const sum = centers.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
    for (const p of pixels) {
      let best = 0;
      let near = Number.POSITIVE_INFINITY;
      for (let i = 0; i < centers.length; i++) {
        const c = centers[i];
        const d = (p.L - c.L) ** 2 * 0.6 + (p.a - c.a) ** 2 * 3 + (p.b - c.b) ** 2 * 3;
        if (d < near) {
          near = d;
          best = i;
        }
      }
      const s = sum[best];
      s.L += p.L;
      s.a += p.a;
      s.b += p.b;
      s.n++;
    }
    centers = sum.map((s, i) => (s.n ? { L: s.L / s.n, a: s.a / s.n, b: s.b / s.n } : centers[i]));
    sizes = sum.map((s) => s.n);
  }
  return centers
    .map((c, i) => ({ ...c, share: sizes[i] / pixels.length }))
    .filter((g) => g.share > 0.012);
}

const hueGap = (x: Lab, y: Lab) => {
  const d = Math.abs(Math.atan2(x.b, x.a) - Math.atan2(y.b, y.a));
  return Math.min(d, Math.PI * 2 - d);
};

export function warm(c: Lab): Lab {
  const hue = (Math.atan2(c.b, c.a) * 180) / Math.PI;
  if (hue < 62 || hue > 118) return c;
  const to = ((62 + (hue - 62) * 0.18) * Math.PI) / 180;
  return { L: c.L, a: Math.cos(to) * chroma(c), b: Math.sin(to) * chroma(c) };
}

export const LIGHT = { min: 0.36, max: 0.6, chroma: 0.17 };

function turned(c: Lab, by: number): Lab {
  const hue = Math.atan2(c.b, c.a);
  const way = Math.sin(1.05 - hue) >= 0 ? 1 : -1;
  const to = hue + by * way;
  return { L: c.L, a: Math.cos(to) * chroma(c), b: Math.sin(to) * chroma(c) };
}

function inks(first: Lab, second: Lab) {
  const gray = chroma(first) < 0.022;
  const dark = gray ? { L: 0.25, a: 0, b: 0 } : reshape(first, 0.27, 0.36, 0.15);
  const close = chroma(second) < 0.04 || hueGap(second, first) < 0.6;
  const base = gray || !close ? second : turned(first, 0.42);
  const least = chroma(base) < 0.02 ? 0 : 0.1;
  const strong = Math.max(chroma(base), least) / Math.max(chroma(base), 0.001);
  const bright = least
    ? { L: base.L, a: base.a * strong, b: base.b * strong }
    : { L: base.L, a: 0, b: 0 };
  return {
    ink: css(toRgb(dark)),
    second: css(toRgb(reshape(bright, 0.76, 0.84, 0.15))),
  };
}

export function fromPixels(pixels: Lab[]): Palette {
  const found = groups(pixels);
  if (found.length === 0) return NEUTRAL;
  const weight = (g: Group) => g.share ** 0.45 * (chroma(g) + 0.012) * (0.35 + Math.min(g.L, 0.8));
  const ranked = [...found].sort((p, q) => weight(q) - weight(p));
  const first = ranked[0];
  const rest = ranked.slice(1).filter((g) => chroma(g) > 0.03 || chroma(first) < 0.03);
  const second =
    [...rest].sort(
      (p, q) => weight(q) * (0.4 + hueGap(q, first)) - weight(p) * (0.4 + hueGap(p, first)),
    )[0] ?? first;
  const third = rest.find((g) => g !== second) ?? { ...first, L: first.L * 0.7 };
  const light = (c: Lab) => css(toRgb(reshape(warm(c), LIGHT.min, LIGHT.max, LIGHT.chroma)));
  return {
    lights: [light(first), light(second), light(third)],
    glow: light(first),
    ...inks(first, second),
    accent: chroma(first) < 0.022 ? BRIGHT : css(toRgb(reshape(first, 0.84, 0.88, 0.11))),
  };
}

const BRIGHT = "rgb(250 249 251)";

export const NEUTRAL: Palette = {
  lights: ["rgb(96 96 106)", "rgb(70 70 80)", "rgb(82 82 92)"],
  glow: "rgb(96 96 106)",
  accent: BRIGHT,
  ink: "rgb(28 34 111)",
  second: "rgb(255 138 107)",
};

const known = new Map<string, Palette>();
const pending = new Map<string, Promise<Palette>>();

export const knownPalette = (cover: string | null) => (cover ? known.get(cover) : NEUTRAL);

export function readPalette(cover: string): Promise<Palette> {
  const running = pending.get(cover);
  if (running) return running;
  const job = new Promise<Palette>((done) => {
    const finish = (p: Palette) => {
      known.set(cover, p);
      done(p);
    };
    const read = (image: HTMLImageElement) => {
      const size = 44;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const g = canvas.getContext("2d", { willReadFrequently: true });
      if (!g) return finish(NEUTRAL);
      g.drawImage(image, 0, 0, size, size);
      const { data } = g.getImageData(0, 0, size, size);
      const pixels: Lab[] = [];
      for (let i = 0; i < data.length; i += 4)
        pixels.push(toLab([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]));
      finish(fromPixels(pixels));
    };
    picture(cover, 60)
      .then(read)
      .catch(() => finish(NEUTRAL));
  });
  pending.set(cover, job);
  return job;
}
