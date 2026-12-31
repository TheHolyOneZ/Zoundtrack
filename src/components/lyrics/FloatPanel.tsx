import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { coverAt } from "@/lib/cover";
import {
  FLOAT_SIZE,
  FLOATS,
  type FloatId,
  type FloatLook,
  floatStyle,
  INKS,
  sameFloat,
} from "@/lib/float";
import { usePalette } from "@/lib/hooks";
import { FONTS, type FontId } from "@/lib/looks";
import type { Verse } from "@/lib/lyrics";
import { useCurrent } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { useFits } from "../Guided";
import { Slide, Tabs, Tip, Toggle } from "../ui";
import { fill, Words } from "./Sung";

const LINE = "and every window sings along";
const VERSE: Verse = {
  at: 0,
  end: 2.6,
  text: LINE,
  exact: true,
  words: LINE.split(" ").map((text, i, all) => ({
    text: i < all.length - 1 ? `${text} ` : text,
    at: i * 0.46,
  })),
};

function Sample({ look, size }: { look: FloatLook; size: number }) {
  const cover = useCurrent()?.album.cover ?? null;
  const { accent } = usePalette(cover);
  const box = useRef<HTMLParagraphElement>(null);
  const beats = useRef<Animation[]>([]);
  const shown = Math.min(Math.round(size * 0.78), look.lines > 2 ? 42 : 50);
  const sing = () => {
    for (const a of beats.current) a.cancel();
    if (!box.current) return;
    beats.current = fill(box.current, VERSE).map(({ element, frames, after, length, easing }) =>
      element.animate(frames, {
        delay: 250 + after * 1000,
        duration: length * 1000,
        easing: easing ?? "linear",
        fill: "both",
      }),
    );
  };
  useLayoutEffect(sing, [look]);
  return (
    <button type="button" className="float-sample" aria-label="Sing it again" onClick={sing}>
      <i style={cover ? { backgroundImage: `url("${coverAt(cover, 900)}")` } : undefined} />
      <span
        className="float-lines"
        data-back={look.back}
        data-edge={look.edge}
        data-align={look.align}
        data-sing={look.sing}
        style={floatStyle(look, shown, accent) as CSSProperties}
      >
        {look.lines > 2 && <span className="float-other float-before">The city hums below us</span>}
        <span ref={box} className="float-now">
          <Words verse={VERSE} />
        </span>
        {look.lines > 1 && <span className="float-other">until the morning takes the moon</span>}
      </span>
    </button>
  );
}

function Line({
  title,
  sub,
  also,
  children,
}: {
  title: string;
  sub?: string;
  also?: string;
  children: React.ReactNode;
}) {
  if (!useFits(title, sub, also, "lyrics on the desktop")) return null;
  return (
    <div className="set">
      <span>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {children}
    </div>
  );
}

export function FloatPanel() {
  const { words, float: look, wordsSize: size, wordsThrough: through, set } = useUi();
  const change = (values: Partial<FloatLook>) => set({ float: { ...look, ...values } });
  const seen = useFits("lyrics on the desktop look font letters style karaoke");
  return (
    <>
      <Line
        title="Lyrics on the desktop"
        sub="They float over all other windows. The bar under them has the buttons"
      >
        <Toggle label="Lyrics on the desktop" on={words} onChange={(on) => set({ words: on })} />
      </Line>
      {seen && (
        <div className="guided-block float-panel">
          <Sample look={look} size={size} />
          <div className="float-looks" role="radiogroup" aria-label="Ready looks">
            {(Object.entries(FLOATS) as [FloatId, (typeof FLOATS)[FloatId]][]).map(
              ([id, { name, look: ready }]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={sameFloat(look, ready)}
                  onClick={() => change({ ...ready, clear: look.clear, hide: look.hide })}
                >
                  <span
                    className="float-lines"
                    data-back={ready.back}
                    data-edge={ready.edge}
                    data-align="center"
                    style={floatStyle(ready, 19, "var(--cover-accent, #fff)") as CSSProperties}
                  >
                    <span className="float-now">
                      <b>Sing</b> it
                    </span>
                  </span>
                  <small>{name}</small>
                </button>
              ),
            )}
          </div>
          <div className="float-fonts" role="radiogroup" aria-label="Letters">
            {(Object.entries(FONTS) as [FontId, (typeof FONTS)[FontId]][]).map(([id, f]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={look.font === id}
                style={{
                  fontFamily: f.family,
                  fontWeight: f.weight,
                  fontStretch: f.stretch,
                  fontStyle: f.italic ? "italic" : undefined,
                  fontSize: `${14.5 * f.scale}px`,
                }}
                onClick={() => change({ font: id })}
              >
                {f.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <Line title="Size">
        <span className="set-slide">
          <Slide
            label="Size of the lyrics on the desktop"
            value={size - FLOAT_SIZE.min}
            max={FLOAT_SIZE.max - FLOAT_SIZE.min}
            step={2}
            live
            say={(v) => `${Math.round(v + FLOAT_SIZE.min)} pixels`}
            onChange={(v) => set({ wordsSize: Math.round(v + FLOAT_SIZE.min) })}
          />
          <output>{size}</output>
        </span>
      </Line>
      <Line title="Color" also="sung words">
        <span className="float-inks" role="radiogroup" aria-label="Color of the sung words">
          {INKS.map(([value, name]) => (
            <Tip key={value} text={name} side="top">
              <button
                type="button"
                role="radio"
                aria-label={name}
                aria-checked={look.color === value}
                style={{ background: value === "cover" ? "var(--cover-accent, #fff)" : value }}
                data-cover={value === "cover" || undefined}
                onClick={() => change({ color: value })}
              />
            </Tip>
          ))}
        </span>
      </Line>
      <Line title="Words">
        <Tabs
          label="Words"
          value={look.sing}
          options={[
            ["fill", "Fill up"],
            ["pop", "Pop"],
            ["glow", "Shine"],
          ]}
          onChange={(sing) => change({ sing })}
        />
      </Line>
      <Line title="Behind the words">
        <Tabs
          label="Behind the words"
          value={look.back}
          options={[
            ["none", "Nothing"],
            ["haze", "Haze"],
            ["dark", "Dark"],
            ["paper", "Paper"],
            ["color", "Color"],
          ]}
          onChange={(back) =>
            change({ back, edge: back === "none" ? "line" : back === "haze" ? "soft" : "none" })
          }
        />
      </Line>
      <Line title="Around the letters">
        <Tabs
          label="Around the letters"
          value={look.edge}
          options={[
            ["line", "Dark line"],
            ["soft", "Shadow"],
            ["none", "Nothing"],
          ]}
          onChange={(edge) => change({ edge })}
        />
      </Line>
      <Line title="Lines">
        <Tabs
          label="Lines"
          value={String(look.lines)}
          options={[
            ["1", "One"],
            ["2", "And the next"],
            ["3", "Before and next"],
          ]}
          onChange={(n) => change({ lines: Number(n) as FloatLook["lines"] })}
        />
      </Line>
      <Line title="Side">
        <Tabs
          label="Side"
          value={look.align}
          options={[
            ["left", "Left"],
            ["center", "Middle"],
            ["right", "Right"],
          ]}
          onChange={(align) => change({ align })}
        />
      </Line>
      <Line title="How solid">
        <span className="set-slide">
          <Slide
            label="How solid"
            value={look.clear - 0.3}
            max={0.7}
            step={0.05}
            live
            say={(v) => `${Math.round((v + 0.3) * 100)} %`}
            onChange={(v) => change({ clear: Math.round((v + 0.3) * 20) / 20 })}
          />
          <output>{Math.round(look.clear * 100)} %</output>
        </span>
      </Line>
      <Line title="While the music is paused">
        <Tabs
          label="While the music is paused"
          value={look.hide ? "hide" : "stay"}
          options={[
            ["stay", "Stay"],
            ["hide", "Go away"],
          ]}
          onChange={(v) => change({ hide: v === "hide" })}
        />
      </Line>
      <Line
        title="Clicks go through the words"
        sub="Only the bar below them can be touched. Without this you can grab them anywhere"
      >
        <Toggle
          label="Clicks go through the words"
          on={through}
          onChange={(on) => set({ wordsThrough: on })}
        />
      </Line>
    </>
  );
}
