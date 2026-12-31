import { HeartIcon } from "@phosphor-icons/react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { Disc } from "@/lib/overlay";
import { glide, Spring, still } from "@/lib/spring";
import { calm } from "@/lib/stick";
import { Cover } from "../Cover";
import { Sleeve } from "../Sleeve";

export const TINY = 84;
const GAP = 22;
export interface Sizes {
  big: number;
  mid: number;
  room: number;
}
export const WHOLE: Sizes = { big: 260, mid: 148, room: 112 };
export const BAND: Sizes = { big: 172, mid: 112, room: 614 };

export function placeOf(d: number, on: number, { big: BIG, mid: MID, room } = WHOLE) {
  const far = Math.abs(d);
  const near = Math.min(1, far);
  const big = BIG + (MID - BIG) * near;
  const x =
    d >= 0
      ? near * (BIG + room) + Math.max(0, d - 1) * (MID + GAP)
      : -far * (MID + GAP) - near * 14;
  const small = d * (TINY + 12);
  const size = TINY + (big - TINY) * on;
  const high = TINY + (BIG - TINY) * on;
  return { x: small + (x - small) * on, y: (high - size) / 2, size };
}

export function named(discs: Disc[]) {
  const seen = new Map<string, number>();
  return discs.map((d) => {
    const n = seen.get(d.id) ?? 0;
    seen.set(d.id, n + 1);
    return `${d.id} ${n}`;
  });
}

export const Face = memo(function Face({
  disc,
  sleeve,
  playing,
  shown,
}: {
  disc: Disc;
  sleeve: boolean;
  playing: boolean;
  shown: number;
}) {
  if (sleeve && !disc.four && disc.kind !== "artist")
    return <Sleeve cover={disc.cover} playing={playing} />;
  if (disc.four)
    return (
      <span className="cover cover-four">
        {disc.four.map((c) => (
          <Cover key={c} src={c} shown={shown / 2} />
        ))}
      </span>
    );
  return (
    <Cover
      src={disc.cover}
      shown={shown}
      round={disc.kind === "artist"}
      person={disc.kind === "artist"}
    />
  );
});

export interface LaneProps {
  name: string;
  total?: string;
  discs: Disc[];
  front: number;
  plays: number;
  playing: boolean;
  on: boolean;
  top: number;
  gone: boolean;
  wide: number;
  left: number;
  zoom: number;
  round: number;
  sizes?: Sizes;
  onPick: (at: number) => void;
}

export function Lane({
  name,
  total,
  discs,
  front,
  plays,
  playing,
  on,
  top,
  gone,
  wide,
  left,
  zoom,
  round,
  sizes = WHOLE,
  onPick,
}: LaneProps) {
  const box = useRef<HTMLDivElement>(null);
  const s = useRef({ pos: new Spring(front), on: new Spring(+on), top: new Spring(top) }).current;
  const keys = useMemo(() => named(discs), [discs]);
  const base = on ? sizes.big : TINY;

  const draw = () => {
    const el = box.current;
    if (!el) return;
    el.style.transform = `translate3d(0, ${s.top.at.toFixed(2)}px, 0)`;
    for (const item of el.querySelectorAll<HTMLElement>(".over-disc")) {
      const d = Number(item.dataset.at) - s.pos.at;
      const { x, y, size } = placeOf(d, s.on.at, sizes);
      const [face, name] = item.children as unknown as HTMLElement[];
      item.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      face.style.transform = `scale(${(size / base).toFixed(4)})`;
      name.style.transform = `translate3d(0, ${(size + 11).toFixed(2)}px, 0)`;
      const right = Math.min(1, Math.max(0, (wide - left - x - size * 0.5) / 300));
      const past = d < 0 ? Math.max(0, 1 + d * (0.62 - 0.4 * (1 - s.on.at))) : 1;
      const dim = 1 - Math.min(1, Math.abs(d)) * 0.14 * s.on.at;
      item.style.opacity = (right * past * dim).toFixed(3);
      name.style.opacity = (s.on.at * Math.min(1, Math.max(0, Math.abs(d) * 2 - 1))).toFixed(3);
    }
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const step = useRef((dt: number) => {
    const moves = [s.pos, s.on, s.top].map((x) => x.step(dt)).some(Boolean);
    drawRef.current();
    return moves;
  }).current;

  const seen = useRef(round);
  const fresh = seen.current !== round;
  seen.current = round;
  useLayoutEffect(() => {
    if (fresh || calm()) {
      s.pos.jump(front);
      s.on.jump(+on);
      s.top.jump(top);
    } else {
      s.pos.to = front;
      s.on.to = +on;
      s.top.to = top;
      if (Math.abs(front - s.pos.at) > 9) s.pos.at = front - Math.sign(front - s.pos.at) * 9;
      glide(step);
    }
    drawRef.current();
  });
  useEffect(() => () => void still(step), [step]);

  const many = Math.ceil((wide - left) / (on ? sizes.mid + GAP : TINY + 12)) + 1;
  const [first, end] = [Math.max(0, front - (on ? 3 : 4)), Math.min(discs.length, front + many)];
  const [low, high] = [
    Math.max(0, Math.min(first, Math.floor(s.pos.at) - 3)),
    Math.min(discs.length, Math.max(end, Math.ceil(s.pos.at) + 3)),
  ];
  return (
    <div
      ref={box}
      className="over-lane"
      role="listbox"
      aria-label={name}
      data-on={on || undefined}
      data-gone={gone || undefined}
      style={{ "--s": `${base}px`, "--mid": `${sizes.mid}px` } as React.CSSProperties}
    >
      <p className="over-lane-name">
        {name}
        {total && <span>{total}</span>}
      </p>
      {discs.slice(low, high).map((disc, n) => {
        const i = low + n;
        return (
          <button
            key={keys[i]}
            type="button"
            role="option"
            className="over-disc"
            tabIndex={-1}
            data-at={i}
            data-front={(on && i === front) || undefined}
            data-plays={i === plays || undefined}
            aria-selected={on && i === front}
            aria-label={`${disc.title}, ${disc.sub}`}
            onClick={() => onPick(i)}
          >
            <span className="over-face" data-heart={disc.heart || undefined}>
              <Face
                disc={disc}
                sleeve={on && Math.abs(i - front) < 2}
                playing={i === plays && playing}
                shown={base * zoom}
              />
              {disc.heart && <HeartIcon className="over-heart" weight="fill" aria-hidden="true" />}
            </span>
            <span className="over-name">
              <b dir="auto">{disc.title}</b>
              <span dir="auto">{disc.sub}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
