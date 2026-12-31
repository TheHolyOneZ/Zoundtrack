import { useEffect, useRef, useState } from "react";
import { onSlow } from "@/lib/clock";
import { usePalette } from "@/lib/hooks";
import { calm } from "@/lib/stick";
import { glow } from "@/screens/parts";
import { Cover } from "./Cover";

export function CoverSwap({
  src,
  tilt,
  shown,
}: {
  src: string | null;
  tilt?: number;
  shown?: number;
}) {
  const [under, setUnder] = useState(src);
  const [first] = useState(src);
  useEffect(() => {
    const timer = setTimeout(() => setUnder(src), 520);
    return () => clearTimeout(timer);
  }, [src]);
  return (
    <span className="swap" data-tilt={tilt}>
      {under !== src && <Cover src={under} shown={shown} className="swap-old" />}
      <Cover
        key={src}
        src={src}
        shown={shown}
        className={src === first && under === src ? "" : "swap-new"}
      />
      {tilt && <i className="glare" />}
    </span>
  );
}

export function Sleeve({ cover, playing }: { cover: string | null; playing: boolean }) {
  const { glow: light } = usePalette(cover);
  const label = useRef<HTMLSpanElement>(null);
  const turn = useRef(0);
  useEffect(() => {
    if (!playing || calm()) return;
    return onSlow((seconds) => {
      turn.current = (turn.current + seconds * 62) % 360;
      if (label.current) label.current.style.transform = `rotate(${turn.current.toFixed(1)}deg)`;
    });
  }, [playing]);
  return (
    <span className="sleeve" data-playing={playing || undefined} style={glow(light)}>
      <span className="vinyl">
        <span ref={label} className="vinyl-label">
          <Cover key={cover} src={cover} shown={90} round />
        </span>
      </span>
      <CoverSwap src={cover} tilt={7} shown={300} />
    </span>
  );
}
