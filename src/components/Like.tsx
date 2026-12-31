import { type MouseEvent, useEffect, useRef, useState } from "react";
import { usePlayer } from "@/lib/player";
import { calm } from "@/lib/stick";
import type { Song } from "@/lib/types";

const HEART =
  "M16 27.2C15.5 27.2 15 27 14.6 26.7 9.4 22.6 4 18.3 4 12.4 4 8.3 7.1 5.2 10.9 5.2 13 5.2 14.9 6.2 16 7.9 17.1 6.2 19 5.2 21.1 5.2 24.9 5.2 28 8.3 28 12.4 28 18.3 22.6 22.6 17.4 26.7 17 27 16.5 27.2 16 27.2Z";
const WAVE = "M-32 2Q-28 -1.6 -24 2T-16 2T-8 2T0 2T8 2T16 2T24 2T32 2V40H-32Z";
const SPRING =
  "linear(0, .012 1.4%, .11 4.6%, .76 15.2%, 1.02 20.6%, 1.17 25.4%, 1.2 28.6%, 1.18 32.6%, 1.04 43.8%, .99 50.6%, .98 57%, 1 74%, 1)";

const DROPS = [
  [-97, 33, 4.4],
  [-55, 40, 3],
  [-17, 30, 3.7],
  [32, 34, 2.6],
  [148, 34, 2.7],
  [196, 30, 3.8],
  [234, 40, 3.1],
].map(([angle, far, r]) => ({
  x: Math.cos((angle * Math.PI) / 180) * far,
  y: Math.sin((angle * Math.PI) / 180) * far,
  r,
}));

function fly(from: Element) {
  const goal = document.querySelector<HTMLElement>("[data-likes]");
  if (!goal || calm()) return;
  const [a, b] = [from.getBoundingClientRect(), goal.getBoundingClientRect()];
  if (!b.width) return;
  const [x, y] = [a.left + a.width / 2, a.top + a.height / 2];
  const [dx, dy] = [b.left + b.width / 2 - x, b.top + b.height / 2 - y];
  const far = Math.hypot(dx, dy);
  if (far < 60) return;
  const drop = document.createElement("i");
  drop.className = "like-flight";
  drop.style.left = `${x}px`;
  drop.style.top = `${y}px`;
  const bow = Math.min(150, far * 0.24);
  drop.style.offsetPath = `path("M0 0C${dx * 0.12} ${dy * 0.1 - bow} ${dx * 0.62} ${dy * 0.6 - bow} ${dx} ${dy}")`;
  document.body.append(drop);
  const time = 420 + far * 0.32;
  drop
    .animate(
      [
        { offsetDistance: "0%", scale: "0.5", opacity: 0 },
        { offsetDistance: "9%", scale: "1.1 0.9", opacity: 1, offset: 0.12 },
        { offsetDistance: "78%", scale: "1.5 0.62", offset: 0.76 },
        { offsetDistance: "100%", scale: "0.7", opacity: 1 },
      ],
      { duration: time, delay: 190, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "backwards" },
    )
    .finished.then(() => {
      drop.remove();
      goal.animate([{ scale: "0.8" }, { scale: "1.28", offset: 0.35 }, { scale: "1" }], {
        duration: 460,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      });
    })
    .catch(() => drop.remove());
}

let count = 0;

export function Like({
  song: whole,
  size = 19,
  small,
  tab = 0,
}: {
  song: Song;
  size?: number;
  small?: boolean;
  tab?: number;
}) {
  const song = whole.id;
  const liked = usePlayer((s) => s.liked.has(song));
  const [show, setShow] = useState<{ id: number; on: boolean } | null>(null);
  const box = useRef<HTMLButtonElement>(null);
  const shown = useRef(song);
  if (shown.current !== song) {
    shown.current = song;
    if (show) setShow(null);
  }
  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(() => setShow(null), show.on ? 1000 : 620);
    return () => clearTimeout(timer);
  }, [show]);
  const label = liked ? "Remove from liked songs" : "Like";
  const press = (e: MouseEvent) => {
    usePlayer.getState().like(song, whole);
    if (calm()) return;
    setShow({ id: ++count, on: !liked });
    if (!liked && e.detail > 0 && box.current) fly(box.current);
  };
  return (
    <button
      ref={box}
      type="button"
      className="ibtn like"
      data-size={small ? "sm" : undefined}
      data-on={liked || undefined}
      aria-label={label}
      aria-pressed={liked}
      title={label}
      tabIndex={tab}
      onClick={press}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <svg
        key={show?.id ?? 0}
        viewBox="0 0 32 32"
        width={size * 1.12}
        height={size * 1.12}
        data-show={show ? (show.on ? "fill" : "drain") : undefined}
        aria-hidden="true"
      >
        {show && (
          <>
            <clipPath id={`heart${show.id}`}>
              <path d={HEART} />
            </clipPath>
            <circle className="like-ring" cx="16" cy="16" r="13" />
            {show.on ? (
              DROPS.map((d) => (
                <circle
                  key={d.x}
                  className="like-drop"
                  cx="16"
                  cy="16"
                  r={d.r}
                  style={{ "--x": `${d.x}px`, "--y": `${d.y}px` } as React.CSSProperties}
                />
              ))
            ) : (
              <circle className="like-tear" cx="16" cy="25.5" r="2.3" />
            )}
          </>
        )}
        <g className="like-body">
          <path className="like-line" d={HEART} />
          {show ? (
            <g clipPath={`url(#heart${show.id})`}>
              <path className="like-level" d={WAVE} />
            </g>
          ) : (
            liked && <path className="like-full" d={HEART} />
          )}
        </g>
      </svg>
    </button>
  );
}
export { SPRING };
