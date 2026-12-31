import { useLayoutEffect, useMemo, useRef } from "react";
import type { Verse } from "@/lib/lyrics";
import { useNow } from "./Flow";
import { type Beat, fill, useBeats, Words } from "./Sung";

const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

function useFit(max: number, what: unknown) {
  const text = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = text.current;
    const room = el?.parentElement;
    if (!el || !room) return;
    const measure = () => {
      let low = 20;
      let high = max;
      for (let i = 0; i < 9; i++) {
        const size = (low + high) / 2;
        el.style.fontSize = `${size}px`;
        const fits = el.scrollHeight <= room.clientHeight && el.scrollWidth <= room.clientWidth + 1;
        if (fits) low = size;
        else high = size;
      }
      el.style.fontSize = `${Math.floor(low)}px`;
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(room);
    return () => watch.disconnect();
  }, [what, max]);
  return text;
}

export function OneLine({ verses, song }: { verses: Verse[]; song?: string }) {
  const now = useNow(verses, song);
  const verse = verses[now];
  const next = verses[now + 1];
  const text = useFit(170, verse);
  useBeats(text, verse, song, !!verse && !verse.gap, (el, v) => [
    ...fill(el, v),
    ...[...el.children].map(
      (word, i): Beat => ({
        element: word.firstElementChild!.parentElement!,
        frames: [
          { opacity: 0, filter: "blur(10px)" },
          { opacity: 1, filter: "blur(0px)" },
        ],
        after: Math.min(i * 0.035, 0.3) - 0.05,
        length: 0.4,
        easing: OUT,
      }),
    ),
  ]);
  return (
    <div className="oneline">
      <div className="oneline-room">
        <div key={now} ref={text} dir="auto" className="oneline-now">
          {verse && !verse.gap ? (
            <Words verse={verse} />
          ) : (
            <span className="note" aria-hidden="true" />
          )}
        </div>
      </div>
      <p key={`n${now}`} dir="auto">
        {next?.gap ? "" : (next?.text ?? "")}
      </p>
    </div>
  );
}

function dice(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return s / 4294967296;
  };
}

interface Spot {
  size: number;
  turn: number;
  x: number;
  y: number;
}

export function Drift({ verses, song }: { verses: Verse[]; song?: string }) {
  const now = useNow(verses, song);
  const verse = verses[now];
  const text = useFit(150, verse);
  const spots = useMemo((): Spot[] => {
    const roll = dice(now + 7);
    return (verse?.words ?? []).map((w) => ({
      size: 0.62 + roll() * 0.5 + Math.min(0.5, w.text.trim().length * 0.055),
      turn: (roll() - 0.5) * 7,
      x: (roll() - 0.5) * 0.5,
      y: (roll() - 0.5) * 0.42,
    }));
  }, [verse, now]);
  useBeats(text, verse, song, !!verse && !verse.gap, (el, v) => [
    ...[...el.children].map((word, i): Beat => {
      const { turn, x, y } = spots[i];
      const home = `translate(${x}em, ${y}em) rotate(${turn}deg)`;
      return {
        element: word,
        frames: [
          { opacity: 0, filter: "blur(14px)", transform: `${home} scale(1.7)` },
          { opacity: 1, filter: "blur(0px)", transform: `${home} scale(1)`, offset: 0.32 },
          { opacity: 1, filter: "blur(0px)", transform: `${home} translateY(-0.16em) scale(1)` },
        ],
        after: v.words[i].at - v.at - 0.06,
        length: Math.max(1.6, v.end - v.words[i].at + 0.6),
        easing: "ease-out",
      };
    }),
  ]);
  return (
    <div className="drift">
      <div key={now} ref={text} dir="auto" className="drift-now">
        {verse && !verse.gap ? (
          verse.words.map((word, i) => (
            <span key={i} style={{ fontSize: `${spots[i].size}em` }}>
              {word.text.trim()}
            </span>
          ))
        ) : (
          <span className="note" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

export function SingAlong({ verses, song }: { verses: Verse[]; song?: string }) {
  const now = useNow(verses, song);
  const sung = useMemo(() => verses.filter((v) => !v.gap), [verses]);
  const verse = verses[now];
  const at =
    verse?.gap || !verse
      ? sung.findIndex((v) => v.at >= (verse?.end ?? 0)) - 1
      : sung.indexOf(verse);
  const pair = at % 2 === 0 ? [at, at + 1] : [at + 1, at];
  return (
    <div className="along">
      {pair.map((i, row) => (
        <AlongLine
          key={row}
          verse={sung[i]}
          now={sung[i] !== undefined && sung[i] === verse}
          song={song}
        />
      ))}
    </div>
  );
}

function AlongLine({ verse, now, song }: { verse?: Verse; now: boolean; song?: string }) {
  const text = useFit(84, verse);
  useBeats(text, verse, song, now, (el, v) => {
    const words = [...el.querySelectorAll<HTMLElement>(".word")];
    const ball = el.querySelector(".ball");
    const beats = fill(el, v);
    if (!ball || !words.length) return beats;
    const spot = (w: HTMLElement) => ({
      x: w.offsetLeft + w.offsetWidth / 2 - 7,
      y: w.offsetTop - 8,
    });
    words.forEach((word, i) => {
      const to = spot(word);
      const from = i ? spot(words[i - 1]) : { x: to.x - 40, y: to.y - 30 };
      const start = i ? v.words[i - 1].at : v.at - 0.4;
      const length = v.words[i].at - start;
      const high = Math.min(from.y, to.y) - Math.min(46, 16 + length * 34);
      beats.push({
        element: ball,
        frames: Array.from({ length: 9 }, (_, k) => {
          const t = k / 8;
          const y =
            (1 - t) ** 2 * from.y +
            2 * t * (1 - t) * (2 * high - (from.y + to.y) / 2) +
            t * t * to.y;
          return { transform: `translate(${from.x + (to.x - from.x) * t}px, ${y}px)`, opacity: 1 };
        }),
        after: start - v.at,
        length: Math.max(0.05, length),
      });
    });
    return beats;
  });
  return (
    <div className="along-room">
      <div key={verse?.at} ref={text} dir="auto" className="along-line" data-now={now || undefined}>
        {verse && <Words verse={verse} />}
        {now && <i className="ball" aria-hidden="true" />}
      </div>
    </div>
  );
}
