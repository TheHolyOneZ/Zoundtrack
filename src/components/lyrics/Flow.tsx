import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { onVerse, type Verse, verseAt } from "@/lib/lyrics";
import { usePlayer } from "@/lib/player";
import { fill, useBeats, Words } from "./Sung";

function Rest({ verse, now, song }: { verse: Verse; now: boolean; song?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useBeats(box, verse, song, now, (el, v) =>
    [...el.children].map((dot, i) => {
      const third = (v.end - v.at) / 3;
      return {
        element: dot,
        frames: [
          { opacity: 0.28, transform: "scale(0.8)" },
          { opacity: 1, transform: "scale(1.12)" },
        ],
        after: third * i,
        length: third,
      };
    }),
  );
  return (
    <span className="rest" ref={box} role="img" aria-label="Only music">
      <i />
      <i />
      <i />
    </span>
  );
}

function Row({ verse, now, song }: { verse: Verse; now: boolean; song?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useBeats(box, verse, song, now && verse.exact && !verse.gap, fill);
  if (verse.gap) return <Rest verse={verse} now={now} song={song} />;
  return (
    <span ref={box} data-exact={verse.exact || undefined}>
      {verse.exact ? <Words verse={verse} /> : verse.text}
    </span>
  );
}

export function Flow({
  verses,
  song,
  place = 0.36,
}: {
  verses: Verse[];
  song?: string;
  place?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(-1);
  const [away, setAway] = useState<number | null>(null);
  const first = useRef(true);
  const timer = useRef(0);

  useEffect(() => onVerse(verses, song, setNow), [verses, song]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const settle = (jump: boolean) => {
      const lines = [...el.children] as HTMLElement[];
      const current = lines[Math.max(0, now)];
      if (!current) return;
      const target =
        el.clientHeight * place - current.offsetTop - current.offsetHeight / 2 + (away ?? 0);
      lines.forEach((line, i) => {
        const far = Math.abs(i - now);
        line.dataset.far = String(Math.min(5, far));
        const wait = away !== null || jump ? 0 : Math.min(7, Math.max(0, i - now + 1)) * 34;
        line.style.transition = jump
          ? "none"
          : `transform ${away !== null ? 120 : 640}ms cubic-bezier(0.32, 0.72, 0, 1) ${wait}ms, opacity 0.36s, filter 0.36s, color 0.36s`;
        line.style.transform = `translateY(${target}px)`;
      });
    };
    settle(first.current);
    first.current = false;
    const watch = new ResizeObserver(() => settle(true));
    watch.observe(el);
    return () => watch.disconnect();
  }, [now, away, verses, place]);

  const scroll = (by: number) => {
    setAway((a) => (a ?? 0) - by);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAway(null), 2600);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div
      ref={box}
      className="flow"
      data-away={away !== null || undefined}
      onWheel={(e) => scroll(e.deltaY)}
    >
      {verses.map((verse, i) => (
        <button
          key={verse.at}
          type="button"
          dir="auto"
          className="verse"
          data-now={i === now || undefined}
          data-past={i < now || undefined}
          onClick={() => {
            setAway(null);
            usePlayer.getState().seek(verse.at + 0.01);
          }}
        >
          <Row verse={verse} now={i === now} song={song} />
        </button>
      ))}
    </div>
  );
}

export function useNow(verses: Verse[], song: string | undefined) {
  const [now, setNow] = useState(() => verseAt(verses, 0));
  useEffect(() => onVerse(verses, song, setNow), [verses, song]);
  return now;
}
