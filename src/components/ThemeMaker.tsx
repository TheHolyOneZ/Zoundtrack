import { CaretRightIcon, ImageIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { FRAMES, type Frame } from "@/lib/frame";
import { USUAL } from "@/lib/layout";
import { FONTS, type FontId, LOOKS, type LookId, sameLook } from "@/lib/looks";
import { overOf } from "@/lib/over-look";
import { canOverlay } from "@/lib/overlay";
import { change, finishTheme, shrink, stopMaking, useThemes } from "@/lib/own-themes";
import { knownPalette } from "@/lib/palette";
import { useCurrent } from "@/lib/player";
import { setup } from "@/lib/sound";
import { BASES, hexOf, type OwnTheme } from "@/lib/theme";
import { toast, useUi } from "@/lib/ui";
import { keys } from "@/lib/window";
import { THEMES } from "@/themes";
import { FrameMini } from "@/themes/Free";
import { FrameEditor } from "./FrameEditor";
import { Paint } from "./Paint";
import { Toggle } from "./ui";

function startColors(cover: string | null): [string, string, string] {
  const lights = knownPalette(cover)?.lights ?? [];
  const hex = lights.map((c) => {
    const n = (c.match(/[\d.]+/g) ?? []).map(Number);
    return n.length >= 3 ? hexOf([n[0] / 255, n[1] / 255, n[2] / 255]) : "#8a7cff";
  });
  return [hex[0] ?? "#8a7cff", hex[1] ?? "#ff7ab8", hex[2] ?? "#2f5bd0"];
}

function Part({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <header>
        <h3>{title}</h3>
        {side}
      </header>
      {children}
    </section>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <span className="mk-choice" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </span>
  );
}

function Line({
  label,
  value,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="mk-line">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        style={{ "--at": `${(value / max) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>
        {value} {unit}
      </output>
    </label>
  );
}

const WELLS = ["Main", "Second", "Third"];

function Colors({ draft }: { draft: OwnTheme }) {
  const cover = useCurrent()?.album.cover ?? null;
  const [at, setAt] = useState<number | null>(null);
  const { colors, ground } = draft;
  const base = BASES[draft.base];
  const usual = base.light ? "#f4f0e6" : "#14121a";
  const now = at === null ? null : at === 3 ? ground : colors?.[at];
  return (
    <>
      <Part
        title="Colors"
        side={
          <Choice
            label="Colors"
            value={colors ? "own" : "cover"}
            options={[
              ["cover", base.paints ? "As they are" : "From the cover"],
              ["own", "My own"],
            ]}
            onChange={(v) => {
              change({ colors: v === "own" ? (colors ?? startColors(cover)) : null });
              setAt(v === "own" ? 0 : null);
            }}
          />
        }
      >
        {colors && (
          <div className="mk-wells">
            {colors.map((c, i) => (
              <button
                key={WELLS[i]}
                type="button"
                aria-pressed={at === i}
                onClick={() => setAt(at === i ? null : i)}
              >
                <i style={{ background: c }} />
                {WELLS[i]}
              </button>
            ))}
          </div>
        )}
        {at !== null && at < 3 && now && (
          <Paint
            value={now}
            onChange={(hex) =>
              colors && change({ colors: colors.with(at, hex) as OwnTheme["colors"] })
            }
          />
        )}
      </Part>
      {base.ground && (
        <Part
          title="Ground"
          side={
            <Choice
              label="Ground"
              value={ground ? "own" : "usual"}
              options={[
                ["usual", "As it is"],
                ["own", "My own"],
              ]}
              onChange={(v) => {
                change({ ground: v === "own" ? usual : null });
                setAt(v === "own" ? 3 : null);
              }}
            />
          }
        >
          {ground && (
            <div className="mk-wells">
              <button
                type="button"
                aria-pressed={at === 3}
                onClick={() => setAt(at === 3 ? null : 3)}
              >
                <i style={{ background: ground }} />
                {base.light ? "A bright color" : "A dark color"}
              </button>
            </div>
          )}
          {at === 3 && now && <Paint value={now} onChange={(hex) => change({ ground: hex })} />}
          {ground && (
            <p className="mk-note">
              Zoundtrack keeps it {base.light ? "bright" : "dark"} enough, so everything stays easy
              to read.
            </p>
          )}
        </Part>
      )}
    </>
  );
}

function Pictures({ draft }: { draft: OwnTheme }) {
  const file = useRef<HTMLInputElement>(null);
  const { picture } = draft;
  return (
    <Part
      title="Picture behind everything"
      side={
        picture && (
          <button
            type="button"
            className="mk-small"
            aria-label="Take the picture away"
            onClick={() => change({ picture: null })}
          >
            <TrashIcon size={16} />
          </button>
        )
      }
    >
      <button
        type="button"
        className="mk-picture"
        style={picture ? { backgroundImage: `url("${picture.src}")` } : undefined}
        onClick={() => file.current?.click()}
      >
        {!picture && (
          <>
            <ImageIcon size={20} />
            Choose a picture
          </>
        )}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={async (e) => {
          const [chosen] = e.target.files ?? [];
          e.target.value = "";
          if (!chosen) return;
          try {
            change({ picture: { veil: 30, blur: 0, ...picture, ...(await shrink(chosen)) } });
          } catch {
            toast("This picture cannot be read. PNG, JPEG and WebP work.");
          }
        }}
      />
      {picture && (
        <>
          <Line
            label="Veil"
            value={picture.veil}
            max={100}
            unit="%"
            onChange={(veil) => change({ picture: { ...picture, veil } })}
          />
          <Line
            label="Blur"
            value={picture.blur}
            max={60}
            unit="px"
            onChange={(blur) => change({ picture: { ...picture, blur } })}
          />
        </>
      )}
    </Part>
  );
}

function Frames({ draft }: { draft: OwnTheme }) {
  const user = useUi((s) => s.layout);
  const moved = Object.values(user).some((v) => v !== null);
  return (
    <Part title="Arrangement">
      <div className="mk-bases" data-wide="" role="radiogroup" aria-label="Arrangement">
        <button
          type="button"
          role="radio"
          aria-checked={!draft.frame}
          onClick={() => change({ frame: null })}
        >
          <span className="mini" data-mini={draft.base} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          As it is
        </button>
        {FRAMES.map(({ id, name, frame, layout }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={sameFrame(draft.frame, frame)}
            onClick={() =>
              change({ frame, layout: layout ? { ...USUAL, ...layout } : draft.layout })
            }
          >
            <FrameMini frame={frame} />
            {name}
          </button>
        ))}
      </div>
      {draft.frame && <FrameEditor frame={draft.frame} onChange={(frame) => change({ frame })} />}
      {(moved || draft.layout) && (
        <label className="mk-check">
          <input
            type="checkbox"
            checked={!!draft.layout}
            onChange={(e) => change({ layout: e.target.checked ? user : null })}
          />
          Take along how I arranged home, buttons and places
        </label>
      )}
    </Part>
  );
}
const sameFrame = (a: Frame | null, b: Frame) => !!a && JSON.stringify(a) === JSON.stringify(b);

export function ThemeMaker() {
  const draft = useThemes((s) => s.draft);
  const [css, setCss] = useState(false);
  const box = useRef<HTMLElement>(null);
  const open = !!draft;
  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const press = (e: KeyboardEvent) => {
      if (e.key === "Escape") stopMaking();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        finishTheme();
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [open]);
  if (!draft) return null;
  const base = BASES[draft.base];
  const look = (Object.keys(LOOKS) as LookId[]).find(
    (id) => draft.look && sameLook(LOOKS[id].look, draft.look),
  );
  return (
    <aside ref={box} className="maker" aria-label="Make a theme" tabIndex={-1}>
      <header>
        <h2>{draft.id ? "Change the theme" : "Make a theme"}</h2>
        <button type="button" className="mk-small" aria-label="Close (Esc)" onClick={stopMaking}>
          <XIcon size={17} />
        </button>
      </header>
      <div className="maker-in">
        <Part title="Made from">
          <div className="mk-bases" role="radiogroup" aria-label="Made from">
            {THEMES.map(({ id, name }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={id === draft.base}
                onClick={() => change({ base: id })}
              >
                <span className="mini" data-mini={id} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                {name}
              </button>
            ))}
          </div>
        </Part>
        <Frames draft={draft} />
        <Colors key={draft.base} draft={draft} />
        {base.corners && (
          <Part
            title="Corners"
            side={
              <Choice
                label="Corners"
                value={draft.corners === null ? "usual" : "own"}
                options={[
                  ["usual", "As they are"],
                  ["own", "My own"],
                ]}
                onChange={(v) => change({ corners: v === "own" ? (draft.corners ?? 14) : null })}
              />
            }
          >
            {draft.corners !== null && (
              <Line
                label="Round"
                value={draft.corners}
                max={32}
                unit="px"
                onChange={(corners) => change({ corners })}
              />
            )}
          </Part>
        )}
        <Part title="Letters">
          <div className="mk-chips" role="radiogroup" aria-label="Letters">
            <button
              type="button"
              role="radio"
              aria-checked={draft.font === null}
              onClick={() => change({ font: null })}
            >
              As they are
            </button>
            {(Object.keys(FONTS) as FontId[]).map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={draft.font === id}
                style={{ fontFamily: FONTS[id].family }}
                onClick={() => change({ font: id })}
              >
                {FONTS[id].name}
              </button>
            ))}
          </div>
        </Part>
        {base.picture && <Pictures draft={draft} />}
        <Part title="Lyrics over the whole window">
          <div className="mk-chips" role="radiogroup" aria-label="Lyrics">
            <button
              type="button"
              role="radio"
              aria-checked={draft.look === null}
              onClick={() => change({ look: null })}
            >
              As they are
            </button>
            {(Object.keys(LOOKS) as LookId[]).map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={look === id}
                onClick={() => change({ look: LOOKS[id].look })}
              >
                {LOOKS[id].name}
              </button>
            ))}
          </div>
        </Part>
        {canOverlay && (
          <Part title="Overlay for games">
            <div className="mk-along">
              <span>Comes along the way it looks in your settings</span>
              <Toggle
                label="The overlay comes along"
                on={draft.overlay !== null}
                onChange={(on) =>
                  change({
                    overlay: on
                      ? { ...draft.overlay, ...overOf(useUi.getState().over, draft.overlay) }
                      : null,
                  })
                }
              />
            </div>
          </Part>
        )}
        <section>
          <button
            type="button"
            className="mk-more"
            aria-expanded={css}
            onClick={() => setCss(!css)}
          >
            <CaretRightIcon size={14} />
            More with CSS
          </button>
          {css && (
            <>
              <textarea
                aria-label="CSS"
                spellCheck={false}
                placeholder={".btn { text-transform: uppercase }"}
                value={draft.css}
                onChange={(e) => change({ css: e.target.value })}
              />
              <p className="mk-note">
                It counts at once, for the whole window. The names of all parts are in the{" "}
                <button type="button" className="link" onClick={() => setup.open("themes")}>
                  guide for themes
                </button>
                .
              </p>
            </>
          )}
        </section>
      </div>
      <footer>
        <input
          aria-label="Name of the theme"
          placeholder="Name of your theme"
          maxLength={40}
          value={draft.name}
          onChange={(e) => change({ name: e.target.value })}
        />
        <button type="button" title={keys("Ctrl S")} onClick={finishTheme}>
          Save
        </button>
      </footer>
    </aside>
  );
}
