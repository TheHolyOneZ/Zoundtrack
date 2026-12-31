import { useEffect, useRef, useState } from "react";
import { picture } from "@/lib/picture";
import { watchSpectrum } from "@/lib/spectrum";
import { calm } from "@/lib/stick";

function record(across: number, down: number) {
  const data = new Uint8ClampedArray(across * down * 4);
  for (let i = 0; i < across * down; i++) {
    const x = ((i % across) + 0.5) / across - 0.5;
    const y = (Math.floor(i / across) + 0.5) / down - 0.5;
    const far = Math.hypot(x, y) * 2;
    const groove =
      0.3 + 0.22 * Math.cos(far * 38) + 0.2 * Math.abs(Math.cos(Math.atan2(y, x) - 0.7));
    const light = far > 1 || far < 0.07 ? 0 : far < 0.34 ? 0.92 : groove;
    data.fill(light * 255, i * 4, i * 4 + 4);
  }
  return data;
}

export async function pixelsOf(cover: string | null, across: number, down = across) {
  if (!cover) return record(across, down);
  const image = await picture(cover, 150);
  const canvas = document.createElement("canvas");
  canvas.width = across;
  canvas.height = down;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, across, down);
  return g.getImageData(0, 0, across, down).data;
}
export const lightOf = (d: Uint8ClampedArray, i: number) =>
  (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;

export function Dots({
  cover,
  across = 30,
  live,
  round,
  className = "",
}: {
  cover: string | null;
  across?: number;
  live?: boolean;
  round?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = box.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    let on = true;
    let stop = () => {};
    pixelsOf(cover, across)
      .then((data) => {
        if (!on || !data) return;
        const cell = Math.max(
          4,
          Math.round((canvas.clientWidth * (devicePixelRatio || 1)) / across),
        );
        canvas.width = canvas.height = cell * across;
        const draw = (beat: number) => {
          g.clearRect(0, 0, canvas.width, canvas.height);
          for (let y = 0; y < across; y++)
            for (let x = 0; x < across; x++) {
              const i = (y * across + x) * 4;
              const [dx, dy] = [(x + 0.5) / across - 0.5, (y + 0.5) / across - 0.5];
              const far = Math.hypot(dx, dy) * 2;
              const edge = round ? Math.min(1, Math.max(0, (1.04 - far) * 2.6)) : 1;
              const push = 1 + beat * 0.55 * Math.max(0, Math.cos((far - beat * 0.9) * 5));
              const r = cell * (0.12 + 0.4 * lightOf(data, i) ** 0.8) * push * edge;
              if (r < 0.35) continue;
              g.fillStyle = `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`;
              g.beginPath();
              g.arc((x + 0.5) * cell, (y + 0.5) * cell, Math.min(r, cell * 0.52), 0, 7);
              g.fill();
            }
        };
        draw(0);
        if (!live || calm()) return;
        let beat = 0;
        let shown = 0;
        let skip = 0;
        stop = watchSpectrum((bars) => {
          let low = 0;
          for (let i = 2; i < 12; i++) low += bars[i];
          const strong = Math.min(1, Math.max(0, low / 10 - 0.4) * 2);
          beat += (strong - beat) * (strong > beat ? 0.55 : 0.12);
          if (skip++ % 2 || Math.abs(beat - shown) < 0.012) return;
          shown = beat;
          draw(beat);
        });
      })
      .catch(() => {});
    return () => {
      on = false;
      stop();
    };
  }, [cover, across, live, round]);
  return <canvas ref={box} className={`dots ${className}`} />;
}

const SIGNS = " .·:-=+*#%@";
export function Ascii({
  cover,
  across = 46,
  down = 23,
}: {
  cover: string | null;
  across?: number;
  down?: number;
}) {
  const [text, setText] = useState("");
  useEffect(() => {
    let on = true;
    pixelsOf(cover, across, down)
      .then((data) => {
        if (!on || !data) return;
        const light = Array.from({ length: across * down }, (_, i) => lightOf(data, i * 4));
        const sorted = [...light].sort((a, b) => a - b);
        const low = sorted[Math.floor(sorted.length * 0.03)];
        const high = sorted[Math.floor(sorted.length * 0.97)];
        const sign = (v: number) =>
          SIGNS[
            Math.min(
              SIGNS.length - 1,
              Math.max(0, Math.floor(((v - low) / Math.max(0.1, high - low)) * SIGNS.length)),
            )
          ];
        setText(
          Array.from({ length: down }, (_, y) =>
            light
              .slice(y * across, (y + 1) * across)
              .map(sign)
              .join(""),
          ).join("\n"),
        );
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [cover, across, down]);
  return (
    <pre className="ascii" aria-hidden="true">
      {text}
    </pre>
  );
}
