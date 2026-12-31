import { useEffect, useMemo, useRef } from "react";
import { coverAt } from "@/lib/cover";
import { calm } from "@/lib/stick";
import type { Song } from "@/lib/types";

const ROWS = 4;
const EACH = 13;

export function coversIn(songs: Song[]) {
  const seen = new Set<string>();
  for (const { album } of songs) {
    if (album.cover) seen.add(album.cover);
    if (seen.size === ROWS * EACH) break;
  }
  return [...seen];
}
export const isWall = (covers: string[]) => covers.length >= 8;

export function Wall({ songs }: { songs: Song[] }) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    const covers = coversIn(songs);
    if (!isWall(covers)) return [];
    return Array.from({ length: ROWS }, (_, r) =>
      Array.from({ length: EACH }, (_, i) => covers[(r * 5 + r * EACH + i) % covers.length]),
    );
  }, [songs]);
  useEffect(() => {
    const el = box.current;
    const pane = el?.closest<HTMLElement>(".sheet");
    if (!el || !pane || calm()) return;
    const lines = [...el.querySelectorAll<HTMLElement>(".wall-row")];
    let frame = 0;
    const at = { x: 0, y: 0 };
    const to = { x: 0, y: 0 };
    const tick = () => {
      at.x += (to.x - at.x) * 0.07;
      at.y += (to.y - at.y) * 0.07;
      lines.forEach((line, i) => {
        const way = (i % 2 ? 1 : -1) * (26 + i * 13);
        line.style.transform = `translate(${(at.x * way).toFixed(2)}px, ${(at.y * (5 + i * 3)).toFixed(2)}px)`;
      });
      frame = Math.hypot(to.x - at.x, to.y - at.y) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      const r = pane.getBoundingClientRect();
      to.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      to.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    pane.addEventListener("pointermove", move, { passive: true });
    return () => {
      pane.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  if (!rows.length) return null;
  return (
    <div ref={box} className="wall" aria-hidden="true">
      <div className="wall-in">
        {rows.map((row, r) => (
          <div key={r} className="wall-row">
            {row.map((src, i) => (
              <img key={i} src={coverAt(src, 130)} alt="" draggable={false} decoding="async" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
