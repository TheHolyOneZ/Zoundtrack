import { type CSSProperties, useEffect, useRef, useState } from "react";
import { usePalette } from "@/lib/hooks";
import { colorPalette, colorPicture, moodPalette, moodPicture } from "@/lib/moods";
import { useWorn } from "@/lib/own-themes";
import type { Palette } from "@/lib/palette";
import { useUi } from "@/lib/ui";

function useMood(cover: string | null): Palette {
  const own = usePalette(cover);
  const mine = useWorn()?.colors;
  return moodPalette(useUi((s) => s.mood)) ?? (mine ? colorPalette(mine) : own);
}

export function useLightCover(cover: string | null) {
  const mine = useWorn()?.colors;
  return moodPicture(useUi((s) => s.mood)) ?? (mine ? colorPicture(mine) : cover);
}

export function useCoverColors(cover: string | null) {
  const { accent, ink, second, glow, lights } = useMood(cover);
  useEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--cover-accent", accent);
    style.setProperty("--cover-ink", ink);
    style.setProperty("--cover-second", second);
    style.setProperty("--cover-glow", glow);
    lights.forEach((light, i) => {
      style.setProperty(`--cover-${i + 1}`, light);
    });
  }, [accent, ink, second, glow, lights]);
}

export function Room({ cover }: { cover: string | null }) {
  const palette = useMood(cover);
  const strength = useUi((s) => s.light) / 100;
  const count = useRef(0);
  const [layers, setLayers] = useState<{ id: number; palette: Palette }[]>([{ id: 0, palette }]);
  useEffect(() => {
    setLayers((old) => {
      const last = old[old.length - 1];
      if (last.palette === palette) return old;
      count.current++;
      return [last, { id: count.current, palette }];
    });
  }, [palette]);
  return (
    <div className="room" aria-hidden="true">
      {layers.map(({ id, palette: { lights } }, i) => (
        <div
          key={id}
          className="room-light"
          data-new={i > 0 || undefined}
          onAnimationEnd={() => setLayers((all) => all.slice(-1))}
          style={
            {
              "--l1": lights[0],
              "--l2": lights[1],
              "--l3": lights[2],
              "--strength": strength * 0.88,
            } as CSSProperties
          }
        />
      ))}
      <div className="room-grain" />
    </div>
  );
}
