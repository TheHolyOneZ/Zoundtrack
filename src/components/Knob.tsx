import { type CSSProperties, useRef } from "react";

const SWEEP = 270;

export function Knob({
  label,
  value,
  say,
  onChange,
}: {
  label: string;
  value: number;
  say: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const from = useRef<{ angle: number; value: number } | null>(null);
  const set = (v: number) => onChange(Math.min(1, Math.max(0, v)));
  const angle = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (
      (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) /
      Math.PI
    );
  };
  return (
    <div
      className="knob"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={Math.round(value * 100) / 100}
      aria-valuetext={say(value)}
      title={`${label}: ${say(value)}`}
      style={{ "--turn": `${value * SWEEP - SWEEP / 2}deg` } as CSSProperties}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { angle: angle(e), value };
      }}
      onPointerMove={(e) => {
        if (!from.current) return;
        const now = angle(e);
        const by = ((now - from.current.angle + 540) % 360) - 180;
        from.current = {
          angle: now,
          value: Math.min(1, Math.max(0, from.current.value + by / SWEEP)),
        };
        set(from.current.value);
      }}
      onLostPointerCapture={() => {
        from.current = null;
      }}
      onWheel={(e) => set(value - Math.sign(e.deltaY) * 0.04)}
      onKeyDown={(e) => {
        const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key];
        if (!by) return;
        e.preventDefault();
        set(value + by);
      }}
    >
      <i />
    </div>
  );
}
