import { useEffect, useRef } from "react";
import { NEUTRAL, readPalette } from "@/lib/palette";
import { picture } from "@/lib/picture";

const SIZE = 200;
const STEP = 7;
const TURN = (24 * Math.PI) / 180;

function sunset() {
  const light = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const away = Math.hypot(x - 100, y - 100) / 34;
      const water = y > 101 ? 0.5 + 0.5 * Math.sin((y - 101) * 2.1 + Math.sin(x * 0.16) * 1.3) : 1;
      light[y * SIZE + x] = away < 1 ? water : Math.max(0, 0.62 - (away - 1) * 0.34) * water;
    }
  return light;
}

async function brightness(cover: string | null) {
  if (!cover) return sunset();
  const image = await picture(cover, 150);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(image, 0, 0, SIZE, SIZE);
  const { data } = g.getImageData(0, 0, SIZE, SIZE);
  const light = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < light.length; i++)
    light[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
  const sorted = light.slice().sort();
  const low = sorted[Math.floor(sorted.length * 0.04)];
  const high = sorted[Math.floor(sorted.length * 0.96)];
  const range = Math.max(high - low, 0.12);
  for (let i = 0; i < light.length; i++)
    light[i] = Math.min(1, Math.max(0, (light[i] - low) / range));
  return light;
}

export function liveliest(light: Float32Array, rows: number, size = SIZE) {
  const busy = Array.from({ length: size }, (_, y) => {
    let sum = 0;
    let squares = 0;
    for (let x = 0; x < size; x++) {
      const v = light[y * size + x];
      sum += v;
      squares += v * v;
    }
    return squares / size - (sum / size) ** 2;
  });
  let best = 0;
  let most = -1;
  for (let top = 0; top + rows <= size; top++) {
    let all = 0;
    for (let y = top; y < top + rows; y++) all += busy[y];
    if (all > most + 1e-6) {
      most = all;
      best = top;
    }
  }
  return best;
}

function print(canvas: HTMLCanvasElement, light: Float32Array, ink: string) {
  const dpr = globalThis.devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * dpr);
  const height = Math.round(canvas.clientHeight * dpr);
  const g = canvas.getContext("2d");
  if (!g || width === 0 || height === 0) return;
  canvas.width = width;
  canvas.height = height;
  const [r, green, b] = ink.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  const scale = SIZE / width;
  const top = liveliest(light, Math.min(SIZE, Math.ceil(height * scale)));
  const step = STEP * dpr;
  const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
  const at = (x: number, y: number) => {
    const u = Math.min(SIZE - 1.001, Math.max(0, x * scale));
    const v = Math.min(SIZE - 1.001, Math.max(0, top + y * scale));
    const [i, k] = [u | 0, v | 0];
    const [p, q] = [u - i, v - k];
    const n = k * SIZE + i;
    return (
      (light[n] * (1 - p) + light[n + 1] * p) * (1 - q) +
      (light[n + SIZE] * (1 - p) + light[n + SIZE + 1] * p) * q
    );
  };
  const out = g.createImageData(width, height);
  const { data } = out;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x * cos + y * sin) / step;
      const v = (y * cos - x * sin) / step;
      const hill = 0.5 + 0.25 * (Math.cos(u * 2 * Math.PI) + Math.cos(v * 2 * Math.PI));
      const dark = 1 - at(x, y);
      const edge = (dark * 1.16 - 0.08 - (1 - hill)) * step * 0.62;
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = green;
      data[i + 2] = b;
      data[i + 3] = Math.min(1, Math.max(0, edge + 0.5)) * 255;
    }
  }
  g.putImageData(out, 0, 0);
}

export function Halftone({ cover }: { cover: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let watch: ResizeObserver | null = null;
    let wait = 0;
    let gone = false;
    Promise.all([brightness(cover), cover ? readPalette(cover) : NEUTRAL]).then(
      ([light, { ink }]) => {
        if (gone || !light) return;
        watch = new ResizeObserver(() => {
          cancelAnimationFrame(wait);
          wait = requestAnimationFrame(() => print(canvas, light, ink));
        });
        watch.observe(canvas);
      },
      () => {},
    );
    return () => {
      gone = true;
      cancelAnimationFrame(wait);
      watch?.disconnect();
    };
  }, [cover]);
  return <canvas ref={ref} />;
}
