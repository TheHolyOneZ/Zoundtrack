import { CaretDownIcon, CheckIcon, FloppyDiskIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { BANDS, MOST, PRESETS, place, preamp, presetOf, response, STEPS } from "@/lib/equalizer";
import { setEqualizer, useSound } from "@/lib/sound";
import { pitch } from "@/lib/spectrum";
import { useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { system } from "@/lib/window";
import { Spectrum } from "./Spectrum";
import { Button, IconButton, MenuButton, Toggle } from "./ui";

const W = 640;
const H = 216;
const EDGE = 30;
const TOP = 16;
const x = (frequency: number) => EDGE + place(frequency) * (W - EDGE * 2);
const y = (db: number) => H / 2 - (Math.max(-TOP, Math.min(TOP, db)) / TOP) * (H / 2 - 8);

const name = (f: number) => (f >= 1000 ? `${f / 1000}k` : String(f));
const sign = (db: number) => `${db > 0 ? "+" : db < 0 ? "−" : ""}${Math.abs(db).toFixed(1)}`;

const keepSound = (gains: number[]) =>
  useUi.getState().set({
    prompt: {
      title: "Keep this sound",
      placeholder: "For example: Headphones",
      yes: "Keep",
      run: (text) => {
        const name = text.slice(0, 60);
        useUi.setState((s) => ({
          sounds: [...s.sounds.filter((x) => x.name !== name), { name, gains }],
        }));
      },
    },
  });

export function Equalizer() {
  const { reach, on, gains } = useSound((s) => s.equalizer);
  const [held, setHeld] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const curve = useMemo(
    () => STEPS.map((f) => `${x(f).toFixed(1)} ${y(response(gains, f)).toFixed(1)}`).join("L"),
    [gains],
  );
  const quieter = useMemo(() => preamp(gains), [gains]);
  const sounds = useUi((s) => s.sounds);
  const own = sounds.find((x) => x.gains.every((v, i) => Math.abs(v - gains[i]) < 0.05));
  const preset = presetOf(gains) ?? own?.name ?? null;

  const setBand = (i: number, db: number) => {
    const value = Math.round(Math.max(-MOST, Math.min(MOST, db)) * 10) / 10;
    setEqualizer({ gains: gains.with(i, value), on: true });
  };
  const drag = (e: PointerEvent, i: number) => {
    const r = box.current!.getBoundingClientRect();
    const db = ((H / 2 - ((e.clientY - r.top) / r.height) * H) / (H / 2 - 8)) * TOP;
    setBand(i, db - response(gains.with(i, 0), BANDS[i]));
  };

  const pane = useRef<HTMLElement>(null);
  useEffect(() => {
    const press = (e: globalThis.PointerEvent) => {
      const el = e.target as HTMLElement;
      if (pane.current?.contains(el) || el.closest("[data-radix-popper-content-wrapper]")) return;
      if (el.closest('[data-tool="equalizer"]') || pane.current?.querySelector("[data-state=open]"))
        return;
      useUi.getState().set({ equalizer: false });
    };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, []);

  return (
    <section
      ref={pane}
      className="eq glass-live"
      aria-label="Equalizer"
      data-off={!on || undefined}
    >
      <header>
        <h2>Equalizer</h2>
        <Toggle label="Equalizer" on={on} onChange={(v) => setEqualizer({ on: v })} />
        <MenuButton
          items={() => [
            ...PRESETS.map(([text, values]) => ({
              icon: <CheckIcon size={15} style={{ opacity: text === preset ? 1 : 0 }} />,
              text,
              run: () => setEqualizer({ gains: values, on: true }),
            })),
            ...(sounds.length ? (["gap"] as const) : []),
            ...sounds.map(({ name: text, gains: values }) => ({
              icon: <CheckIcon size={15} style={{ opacity: text === preset ? 1 : 0 }} />,
              text,
              run: () => setEqualizer({ gains: values, on: true }),
            })),
            "gap" as const,
            {
              icon: <FloppyDiskIcon size={16} weight="light" />,
              text: "Keep this sound",
              run: () => keepSound(gains),
            },
            ...(own
              ? [
                  {
                    icon: <TrashIcon size={16} weight="light" />,
                    text: `Forget “${own.name}”`,
                    run: () => {
                      useUi.setState({ sounds: sounds.filter((x) => x !== own) });
                      done(`Forgot ${own.name}`, "the sound", () => useUi.setState({ sounds }));
                    },
                  },
                ]
              : []),
          ]}
        >
          <Button className="eq-preset">
            <span>{preset ?? "Your own"}</span>
            <CaretDownIcon size={13} />
          </Button>
        </MenuButton>
        <IconButton
          size="sm"
          label="Close"
          onClick={() => useUi.getState().set({ equalizer: false })}
        >
          <XIcon size={16} />
        </IconButton>
      </header>
      {reach !== "all" && (
        <p className="eq-none">
          {reach === "files"
            ? `On ${system} the equalizer works for your own music files. Spotify's player gives no way to change its sound here.`
            : "The equalizer starts together with the music. It needs PipeWire. Your settings are kept."}
        </p>
      )}
      <div className="eq-plot">
        <Spectrum className="eq-spectrum" place={(i) => x(pitch(i)) / W} width={0.7} />
        <svg ref={box} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <linearGradient id="eq-fill" x1="0" y1="0" x2="0" y2={H} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="var(--accent)" stopOpacity=".85" />
              <stop offset=".5" stopColor="var(--accent)" stopOpacity=".1" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity=".85" />
            </linearGradient>
          </defs>
          {[12, 6, 0, -6, -12].map((db) => (
            <g key={db}>
              <line x1={EDGE} x2={W - EDGE} y1={y(db)} y2={y(db)} data-zero={!db || undefined} />
              <text x={EDGE - 7} y={y(db) + 3.5}>
                {db > 0 ? `+${db}` : db < 0 ? `−${-db}` : 0}
              </text>
            </g>
          ))}
          <path
            className="eq-area"
            fill="url(#eq-fill)"
            d={`M${x(20)} ${H / 2}L${curve}L${x(20000)} ${H / 2}Z`}
          />
          <path className="eq-line" d={`M${curve}`} />
        </svg>
        {BANDS.map((f, i) => (
          <div
            key={f}
            className="eq-band"
            style={{ left: `${(x(f) / W) * 100}%` }}
            role="slider"
            tabIndex={0}
            aria-label={`${name(f)} hertz`}
            aria-orientation="vertical"
            aria-valuemin={-MOST}
            aria-valuemax={MOST}
            aria-valuenow={gains[i]}
            aria-valuetext={`${sign(gains[i])} decibels`}
            data-held={held === i || undefined}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setHeld(i);
              drag(e, i);
            }}
            onPointerMove={(e) => held === i && drag(e, i)}
            onLostPointerCapture={() => setHeld(null)}
            onDoubleClick={() => setBand(i, 0)}
            onWheel={(e) => setBand(i, gains[i] - Math.sign(e.deltaY) * 0.5)}
            onKeyDown={(e) => {
              const by = { ArrowUp: 0.5, ArrowDown: -0.5, PageUp: 3, PageDown: -3 }[e.key];
              if (by) setBand(i, gains[i] + by);
              else if (e.key === "Home" || e.key === "0") setBand(i, 0);
              else return;
              e.preventDefault();
            }}
          >
            <i style={{ top: `${(y(response(gains, f)) / H) * 100}%` }}>
              <output>{sign(gains[i])}</output>
            </i>
            <small>{name(f)}</small>
          </div>
        ))}
      </div>
      <footer>
        <span>
          {quieter < -0.05
            ? `Turned down ${Math.abs(quieter).toFixed(1)} dB so nothing crackles`
            : "Full volume"}
        </span>
        <span>Double-click a point to reset it</span>
      </footer>
    </section>
  );
}
