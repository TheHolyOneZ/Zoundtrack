import { HeartIcon } from "@phosphor-icons/react";
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Disc } from "@/lib/overlay";
import { glide, Spring, still } from "@/lib/spring";
import { calm } from "@/lib/stick";
import { Face, named } from "./Lane";

const ROW = 64;
const AIR = 12;

export function Column({
  name,
  discs,
  front,
  plays,
  playing,
  zoom,
  round,
  onPick,
}: {
  name: string;
  discs: Disc[];
  front: number;
  plays: number;
  playing: boolean;
  zoom: number;
  round: number;
  onPick: (at: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const [high, setHigh] = useState(600);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setHigh(el.clientHeight || 600);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const fits = Math.max(1, Math.floor(high / ROW));
  const most = Math.max(0, discs.length * ROW + AIR * 2 - high);
  const top = Math.min(most, Math.max(0, (front - Math.floor(fits * 0.3)) * ROW));
  const s = useRef({ top: new Spring(top), mark: new Spring(front * ROW) }).current;
  const draw = useRef(() => {
    if (rows.current)
      rows.current.style.transform = `translate3d(0, ${(-s.top.at).toFixed(2)}px, 0)`;
    rows.current?.style.setProperty("--mark", `${s.mark.at.toFixed(2)}px`);
  }).current;
  const step = useRef((dt: number) => {
    const moves = [s.top, s.mark].map((x) => x.step(dt)).some(Boolean);
    draw();
    return moves;
  }).current;
  const seen = useRef("");
  useLayoutEffect(() => {
    const now = `${round} ${name}`;
    const fresh = seen.current !== now;
    seen.current = now;
    const far = Math.abs(front * ROW - s.mark.at) > high;
    if (fresh || far || calm()) {
      s.top.jump(top);
      s.mark.jump(front * ROW);
    } else {
      s.top.to = top;
      s.mark.to = front * ROW;
      glide(step);
    }
    draw();
  }, [round, name, front, top, high, s, draw, step]);
  useEffect(() => () => void still(step), [step]);

  const keys = useMemo(() => named(discs), [discs]);
  const first = Math.max(0, Math.floor(Math.min(top, s.top.at) / ROW) - 2);
  const end = Math.min(discs.length, Math.ceil((Math.max(top, s.top.at) + high) / ROW) + 2);
  return (
    <div ref={box} className="over-column" role="listbox" aria-label={name}>
      <div ref={rows} style={{ height: discs.length * ROW }}>
        <i aria-hidden="true" />
        {discs.slice(first, end).map((disc, n) => {
          const i = first + n;
          return (
            <button
              key={keys[i]}
              type="button"
              role="option"
              className="over-row"
              tabIndex={-1}
              data-front={i === front || undefined}
              data-plays={i === plays || undefined}
              aria-selected={i === front}
              style={{ "--at": `${i * ROW}px` } as CSSProperties}
              onClick={() => onPick(i)}
            >
              <span className="over-row-face" data-heart={disc.heart || undefined}>
                <Face
                  disc={disc}
                  sleeve={false}
                  playing={i === plays && playing}
                  shown={50 * zoom}
                />
                {disc.heart && (
                  <HeartIcon className="over-heart" weight="fill" aria-hidden="true" />
                )}
              </span>
              <span>
                <b dir="auto">{disc.title}</b>
                <small dir="auto">{disc.sub}</small>
              </span>
              {disc.note && <em>{disc.note}</em>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
