import { type PointerEvent, useEffect, useRef, useState } from "react";
import { HEX, hexOf, rgbOf } from "@/lib/theme";

type Hsv = [h: number, s: number, v: number];

function toHsv(hex: string): Hsv {
  const [r, g, b] = rgbOf(hex);
  const most = Math.max(r, g, b);
  const d = most - Math.min(r, g, b);
  const h =
    d === 0
      ? 0
      : most === r
        ? ((g - b) / d + 6) % 6
        : most === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
  return [h * 60, most ? d / most : 0, most];
}
function toHex([h, s, v]: Hsv) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return hexOf([f(5), f(3), f(1)]);
}

function drag(e: PointerEvent<HTMLElement>, tell: (x: number, y: number) => void) {
  const el = e.currentTarget;
  if (e.type === "pointerdown") el.setPointerCapture(e.pointerId);
  else if (!el.hasPointerCapture(e.pointerId)) return;
  const r = el.getBoundingClientRect();
  const part = (v: number) => Math.min(1, Math.max(0, v));
  tell(part((e.clientX - r.left) / r.width), part((e.clientY - r.top) / r.height));
}

export function Paint({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => toHsv(value));
  const [typed, setTyped] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    if (value === last.current) return;
    last.current = value;
    setTyped(value);
    setHsv((old) => {
      const now = toHsv(value);
      return now[1] < 0.004 ? [old[0], now[1], now[2]] : now;
    });
  }, [value]);
  const set = (next: Hsv) => {
    setHsv(next);
    const hex = toHex(next);
    last.current = hex;
    setTyped(hex);
    onChange(hex);
  };
  const [h, s, v] = hsv;
  const field = (e: PointerEvent<HTMLElement>) => drag(e, (x, y) => set([h, x, 1 - y]));
  const line = (e: PointerEvent<HTMLElement>) =>
    drag(e, (x) => set([Math.min(359.9, x * 360), s, v]));
  return (
    <div className="paint">
      <div
        className="paint-field"
        role="slider"
        tabIndex={0}
        aria-label="Strength and brightness, arrow keys"
        aria-valuenow={Math.round(s * 100)}
        aria-valuetext={`${Math.round(s * 100)} % strong, ${Math.round(v * 100)} % bright`}
        style={{ backgroundColor: `hsl(${h} 100% 50%)` }}
        onPointerDown={field}
        onPointerMove={field}
        onKeyDown={(e) => {
          const [x, y] =
            { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
              e.key
            ] ?? [];
          if (x === undefined) return;
          e.preventDefault();
          const part = (n: number) => Math.min(1, Math.max(0, n));
          set([h, part(s + x * 0.04), part(v + y * 0.04)]);
        }}
      >
        <i style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: toHex(hsv) }} />
      </div>
      <div className="paint-row">
        <div
          className="paint-line"
          role="slider"
          tabIndex={0}
          aria-label="Color"
          aria-valuenow={Math.round(h)}
          aria-valuemax={360}
          onPointerDown={line}
          onPointerMove={line}
          onKeyDown={(e) => {
            const by = { ArrowRight: 6, ArrowUp: 6, ArrowLeft: -6, ArrowDown: -6 }[e.key];
            if (!by) return;
            e.preventDefault();
            set([(h + by + 360) % 360, s, v]);
          }}
        >
          <i style={{ left: `${(h / 360) * 100}%`, background: `hsl(${h} 100% 50%)` }} />
        </div>
        <input
          aria-label="Color as a number"
          spellCheck={false}
          value={typed}
          maxLength={7}
          onChange={(e) => {
            const text = e.target.value.trim();
            setTyped(text);
            const hex = text.startsWith("#") ? text : `#${text}`;
            if (HEX.test(hex)) onChange(hex.toLowerCase());
          }}
          onBlur={() => setTyped(last.current)}
        />
      </div>
    </div>
  );
}
