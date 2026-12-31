import { useEffect, useRef } from "react";
import { onSlow } from "@/lib/clock";
import { useSound } from "@/lib/sound";
import { BARS, watchSpectrum } from "@/lib/spectrum";

export function Spectrum({
  className,
  place = (i) => (i + 0.5) / BARS,
  width = 0.62,
  mirrored,
  slow,
}: {
  className: string;
  place?: (bar: number) => number;
  width?: number;
  mirrored?: boolean;
  slow?: boolean;
}) {
  const box = useRef<HTMLCanvasElement>(null);
  const here = useRef(place);
  here.current = place;
  const phase = useSound((s) => s.state.phase.is);
  useEffect(() => {
    const canvas = box.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const size = () => {
      const scale = devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
    };
    const watch = new ResizeObserver(size);
    watch.observe(canvas);
    size();
    const draw = (heights: Float32Array) => {
      const { width: w, height: h } = canvas;
      g.clearRect(0, 0, w, h);
      g.fillStyle = getComputedStyle(canvas).color;
      const step = (here.current(1) - here.current(0)) * w;
      const thick = Math.max(1, step * width);
      g.beginPath();
      for (let i = 0; i < BARS; i++) {
        const tall = Math.max(mirrored ? thick : 0, heights[i] * h);
        if (tall < 0.5) continue;
        const x = here.current(i) * w - thick / 2;
        const round = Math.min(thick / 2, tall / 2);
        if (mirrored) g.roundRect(x, (h - tall) / 2, thick, tall, round);
        else g.roundRect(x, h - tall, thick, tall, [round, round, 0, 0]);
      }
      g.fill();
    };
    let latest: Float32Array | null = null;
    const stop = watchSpectrum(slow ? (heights) => (latest = heights) : draw);
    const rest = slow
      ? onSlow(() => {
          if (latest) draw(latest);
          latest = null;
        })
      : () => {};
    return () => {
      stop();
      rest();
      watch.disconnect();
    };
  }, [phase, mirrored, width, slow]);
  return <canvas ref={box} className={className} />;
}
