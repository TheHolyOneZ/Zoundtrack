import { animate } from "motion";
import { useEffect, useRef } from "react";
import { calm } from "@/lib/stick";

const PLAY = [30, 17, 57, 33.5, 57, 66.5, 30, 83, 57, 33.5, 84, 50, 84, 50, 57, 66.5];
const PAUSE = [23, 19, 40, 19, 40, 81, 23, 81, 60, 19, 77, 19, 77, 81, 60, 81];

const half = (p: number[], from: number) =>
  `M${p[from]} ${p[from + 1]}L${p[from + 2]} ${p[from + 3]}L${p[from + 4]} ${p[from + 5]}L${p[from + 6]} ${p[from + 7]}Z`;

export function PlayPause({ playing, size = 18 }: { playing: boolean; size?: number }) {
  const left = useRef<SVGPathElement>(null);
  const right = useRef<SVGPathElement>(null);
  const at = useRef(playing ? 1 : 0);
  const show = (part: number) => {
    at.current = part;
    const points = PLAY.map((v, i) => v + (PAUSE[i] - v) * part);
    left.current?.setAttribute("d", half(points, 0));
    right.current?.setAttribute("d", half(points, 8));
  };
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => {
    const goal = playing ? 1 : 0;
    if (calm() || at.current === goal) return showRef.current(goal);
    const run = animate(at.current, goal, {
      type: "spring",
      duration: 0.42,
      bounce: 0.28,
      onUpdate: (v) => showRef.current(v),
    });
    return () => run.stop();
  }, [playing]);
  const first = playing ? PAUSE : PLAY;
  return (
    <svg className="play-pause" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <path ref={left} d={half(first, 0)} />
      <path ref={right} d={half(first, 8)} />
    </svg>
  );
}
