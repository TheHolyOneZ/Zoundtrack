import { useEffect, useRef } from "react";
import { MARK, pulled } from "@/lib/mark";
import { go } from "@/lib/nav";
import { usePlayer } from "@/lib/player";
import { glide, still } from "@/lib/spring";
import { calm } from "@/lib/stick";
import { Tip } from "./ui";

export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" overflow="visible">
      <path fill="currentColor" d={MARK} />
    </svg>
  );
}

export function HomeMark({ size }: { size?: number }) {
  const box = useRef<HTMLButtonElement>(null);
  const s = useRef({ at: 0, v: 0, to: 0 }).current;
  const step = useRef((dt: number) => {
    for (let left = dt; left > 0; left -= 0.008) {
      const t = Math.min(left, 0.008);
      s.v += ((s.to - s.at) * 210 - s.v * 9.5) * t;
      s.at += s.v * t;
    }
    const rests = Math.abs(s.to - s.at) < 0.002 && Math.abs(s.v) < 0.02;
    if (rests) s.at = s.to;
    box.current?.querySelector("path")?.setAttribute("d", s.at === 0 ? MARK : pulled(s.at));
    return !rests;
  }).current;
  const pull = (to: number, push = 0) => {
    if (calm()) return;
    s.to = to;
    s.v += push;
    glide(step);
  };
  useEffect(() => {
    let id = usePlayer.getState().queue.songs[usePlayer.getState().queue.at]?.id;
    const stop = usePlayer.subscribe(({ queue, playing }) => {
      const now = queue.songs[queue.at]?.id;
      if (now === id) return;
      if (id && playing) pull(s.to, 9);
      id = now;
    });
    return () => {
      stop();
      still(step);
    };
  }, []);
  return (
    <Tip text="Home" side="bottom">
      <button
        ref={box}
        type="button"
        className="home-mark"
        aria-label="Zoundtrack, home"
        onPointerEnter={() => pull(1)}
        onPointerLeave={() => pull(0)}
        onPointerDown={() => pull(-0.9)}
        onPointerUp={() => pull(1)}
        onClick={() => go({ at: "home" })}
      >
        <Mark size={size} />
      </button>
    </Tip>
  );
}
