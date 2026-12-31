import { animate } from "motion";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { grab, type Load, type Take, useTake } from "@/lib/drag";
import { takeOff } from "@/lib/flight";
import { calm } from "@/lib/stick";
import { PlayDot } from "@/screens/parts";
import { type MenuEntry, menuAt } from "./ui";

export interface Item {
  id: string;
  title: string;
  sub: string;
  cover: string | null;
  face: ReactNode;
  open: () => void;
  play?: () => void;
  menu?: () => MenuEntry[];
  load?: () => Load;
  take?: Take;
}

const SIZE = 196;
function Record({ item, front, children }: { item: Item; front: boolean; children: ReactNode }) {
  const falls = useTake(`crate ${item.id}`, item.take ?? null);
  return (
    <div
      className="crate-i"
      data-front={front || undefined}
      onContextMenu={item.menu && menuAt(item.menu)}
      onPointerDown={(e) => item.load && grab(e, item.load)}
      {...falls}
    >
      {children}
    </div>
  );
}

const LOOSE = 94;

export function Crate({ items, label }: { items: Item[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(0);
  const [front, setFront] = useState(0);
  const at = useRef(0);
  const run = useRef<{ stop(): void } | null>(null);
  const last = items.length - 1;
  const gap = last > 0 ? Math.min(LOOSE, Math.max(18, (wide - SIZE - 40) / last)) : 0;

  const draw = () => {
    const covers = box.current?.querySelectorAll<HTMLElement>(".crate-i");
    covers?.forEach((el, i) => {
      const d = i - at.current;
      const near = Math.min(1, Math.abs(d));
      const side = Math.sign(d);
      const turn = side * near ** 0.7 * -56;
      const room = side * near ** 0.8 * Math.max(0, SIZE * 0.42 - gap * 0.34);
      const back = near * 110 + Math.min(6, Math.abs(d)) * 9;
      el.style.transform = `translateX(${(i * gap + room).toFixed(1)}px) translateZ(${(-back).toFixed(1)}px) rotateY(${turn.toFixed(1)}deg)`;
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 2));
      el.style.setProperty("--dim", (near * 0.42 + Math.min(5, Math.abs(d)) * 0.03).toFixed(3));
    });
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;

  const goal = useRef(0);
  const flip = (to: number, quick = false) => {
    const want = Math.min(last, Math.max(0, to));
    setFront(Math.round(want));
    if (Math.abs(want - goal.current) < 0.001) return;
    goal.current = want;
    run.current?.stop();
    if (calm()) {
      at.current = want;
      return drawRef.current();
    }
    run.current = animate(at.current, want, {
      type: "spring",
      stiffness: quick ? 420 : 190,
      damping: quick ? 38 : 21,
      onUpdate: (v) => {
        at.current = v;
        drawRef.current();
      },
    });
  };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const size = () => setWide(el.clientWidth);
    const watch = new ResizeObserver(size);
    watch.observe(el);
    size();
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => drawRef.current(), [gap, items.length]);
  useEffect(() => () => run.current?.stop(), []);

  const now = items[Math.min(front, last)];
  if (!now) return null;
  const shift = Math.max(0, (wide - SIZE - last * gap) / 2);
  return (
    <div className="crate-room">
      <div
        ref={box}
        className="crate"
        role="listbox"
        aria-label={label}
        onPointerMove={(e) => {
          if (e.pointerType === "touch" || !gap) return;
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left - shift - SIZE / 2;
          const to = Math.min(last, Math.max(0, x / gap));
          const whole = Math.round(to);
          const off = to - whole;
          flip(whole + (Math.abs(off) < 0.3 ? 0 : (off - Math.sign(off) * 0.3) * 0.6), true);
        }}
        onPointerLeave={() => flip(Math.round(goal.current))}
        onKeyDown={(e) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!by) return;
          e.preventDefault();
          const to = Math.min(last, Math.max(0, front + by));
          flip(to);
          box.current
            ?.querySelectorAll<HTMLElement>(".crate-open")
            [to]?.focus({ preventScroll: true });
        }}
      >
        <div className="crate-in" style={{ left: shift }}>
          {items.map((item, i) => (
            <Record key={item.id} item={item} front={i === front}>
              <button
                type="button"
                role="option"
                aria-selected={i === front}
                aria-label={`${item.title}, ${item.sub}`}
                tabIndex={i === front ? 0 : -1}
                className="crate-open"
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && flip(i)}
                onClick={(e) => {
                  if (i !== front && e.detail < 2) return flip(i);
                  takeOff(e.currentTarget.querySelector(".cover"), item.cover);
                  item.open();
                }}
              >
                {item.face}
              </button>
              {item.play && i === front && (
                <PlayDot label={`Play ${item.title}`} onPlay={item.play} />
              )}
            </Record>
          ))}
        </div>
      </div>
      <p
        className="crate-name"
        style={{ left: Math.min(wide - 150, Math.max(150, shift + front * gap + SIZE / 2)) }}
        aria-hidden="true"
      >
        <b key={now.id}>{now.title}</b>
        <span key={now.sub}>{now.sub}</span>
      </p>
    </div>
  );
}
