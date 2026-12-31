import {
  BellIcon,
  BookOpenIcon,
  ChartBarIcon,
  ChatCircleIcon,
  ClockIcon,
  DiceFiveIcon,
  GlobeIcon,
  HeartIcon,
  type Icon,
  LightningIcon,
  ListIcon,
  MoonIcon,
  MusicNoteIcon,
  NotePencilIcon,
  PaletteIcon,
  PlayIcon,
  PlusIcon,
  PuzzlePieceIcon,
  SparkleIcon,
  StarIcon,
  TimerIcon,
  TrophyIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Cover } from "@/components/Cover";
import { songMenu } from "@/components/songMenu";
import { Button, menuAt, Slide, Tabs, Toggle } from "@/components/ui";
import { grab } from "@/lib/drag";
import { time } from "@/lib/format";
import { names } from "@/lib/names";
import { useCurrent, usePlayer } from "@/lib/player";
import { type Block, call, lend, songsIn } from "./host";

const ICONS: Record<string, Icon> = {
  bell: BellIcon,
  book: BookOpenIcon,
  chart: ChartBarIcon,
  chat: ChatCircleIcon,
  clock: ClockIcon,
  dice: DiceFiveIcon,
  globe: GlobeIcon,
  heart: HeartIcon,
  lightning: LightningIcon,
  list: ListIcon,
  moon: MoonIcon,
  music: MusicNoteIcon,
  note: NotePencilIcon,
  palette: PaletteIcon,
  play: PlayIcon,
  plus: PlusIcon,
  sparkle: SparkleIcon,
  star: StarIcon,
  timer: TimerIcon,
  trophy: TrophyIcon,
  wave: WaveformIcon,
};
export function ExtIcon({ name, size = 17 }: { name: string; size?: number }) {
  const Shape = ICONS[name] ?? PuzzlePieceIcon;
  return <Shape size={size} weight="light" />;
}

const text = (v: unknown, most = 4000) =>
  typeof v === "string" || typeof v === "number" ? String(v).slice(0, most) : "";
const number = (v: unknown, usual = 0) => (typeof v === "number" && Number.isFinite(v) ? v : usual);
const cover = (v: unknown) =>
  typeof v === "string" &&
  /^(https:\/\/([a-z0-9-]+\.)+(scdn\.co|spotifycdn\.com|googleusercontent\.com|ggpht\.com|ytimg\.com|sndcdn\.com|mzstatic\.com|dzcdn\.net|deezer\.com)\/|own:|\/demo\/)/.test(
    v,
  )
    ? v
    : null;
const callOf = (v: unknown) => (v as { $call?: unknown } | undefined)?.$call;

function Field({ id, block }: { id: string; block: Block }) {
  const given = text(block.value);
  const [now, setNow] = useState(given);
  const typing = useRef(0);
  useEffect(() => {
    if (!typing.current) setNow(given);
  }, [given]);
  const long = block.lines !== undefined;
  const props = {
    "aria-label": text(block.field, 80),
    placeholder: text(block.hint, 80),
    value: now,
    spellCheck: false,
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target;
      setNow(value);
      clearTimeout(typing.current);
      typing.current = window.setTimeout(() => {
        typing.current = 0;
        call(id, callOf(block.onChange), value);
      }, 350);
    },
  };
  return (
    <label className="xb-field">
      {text(block.field, 80) && <span>{text(block.field, 80)}</span>}
      {long ? (
        <textarea {...props} rows={Math.min(16, Math.max(2, number(block.lines, 4)))} />
      ) : (
        <input {...props} type={block.secret ? "password" : "text"} autoComplete="off" />
      )}
    </label>
  );
}

function Drawing({ id, block }: { id: string; block: Block }) {
  const box = useRef<HTMLCanvasElement>(null);
  const [wide, setWide] = useState(0);
  const name = callOf(block.canvas);
  const height = Math.min(600, Math.max(20, number(block.height, 180)));
  useEffect(() => {
    const el = box.current?.parentElement;
    if (!el) return;
    const watch = new ResizeObserver(() => setWide(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!box.current || !wide || typeof name !== "string") return;
    const css = getComputedStyle(box.current);
    const colors = ["--accent", "--text", "--text-3", "--cover-1", "--cover-2", "--cover-3"];
    const probe = document.createElement("canvas").getContext("2d");
    const plain = colors.map((c) => {
      if (!probe) return "#fff";
      probe.fillStyle = "#fff";
      probe.fillStyle = css.getPropertyValue(c);
      return probe.fillStyle as string;
    });
    return lend(id, name, box.current, plain);
  }, [id, name, wide]);
  return (
    <div className="xb-canvas" style={{ height }}>
      <canvas key={`${wide} ${name}`} ref={box} />
    </div>
  );
}

function Songs({ id, block }: { id: string; block: Block }) {
  const songs = songsIn(id, block.songs);
  const now = useCurrent()?.id;
  if (!songs.length) return <p className="xb-text">{text(block.none, 200) || "No songs."}</p>;
  const play = (at: number) => usePlayer.getState().play(songs, at, false);
  return (
    <ul className="xb-list">
      {songs.slice(0, 500).map((song, i) => (
        <li key={`${song.id} ${i}`}>
          <button
            type="button"
            className="next"
            data-now={song.id === now || undefined}
            onDoubleClick={() => play(i)}
            onKeyDown={(e) => e.key === "Enter" && play(i)}
            onContextMenu={menuAt(() => songMenu([song], () => play(i)))}
            onPointerDown={(e) =>
              grab(e, () => ({ songs: [song], title: song.title, covers: [song.album.cover] }))
            }
          >
            <Cover src={song.album.cover} size={36} />
            <span className="next-t">
              <b>{song.title}</b>
              <small>{names(song.artists)}</small>
            </span>
            <span className="song-time">{time(song.seconds)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function One({ id, block }: { id: string; block: Block }): ReactNode {
  if (Array.isArray(block.row))
    return (
      <div className="xb-row">
        <Blocks id={id} blocks={block.row as Block[]} />
      </div>
    );
  if (block.title !== undefined) return <h3 className="xb-title">{text(block.title, 200)}</h3>;
  if (block.text !== undefined)
    return (
      <p
        className="xb-text"
        data-dim={block.dim ? "" : undefined}
        data-big={block.big ? "" : undefined}
      >
        {text(block.text)}
      </p>
    );
  if (block.button !== undefined)
    return (
      <Button
        kind={block.main ? "main" : "plain"}
        disabled={!!block.off}
        onClick={() => call(id, callOf(block.onPress))}
      >
        {block.icon ? <ExtIcon name={text(block.icon)} size={16} /> : null}
        {text(block.button, 60)}
      </Button>
    );
  if (block.field !== undefined) return <Field id={id} block={block} />;
  if (block.toggle !== undefined)
    return (
      <div className="xb-line">
        <span>{text(block.toggle, 80)}</span>
        <Toggle
          label={text(block.toggle, 80)}
          on={!!block.on}
          onChange={(on) => call(id, callOf(block.onChange), on)}
        />
      </div>
    );
  if (block.slider !== undefined) {
    const max = Math.max(0.001, number(block.max, 1));
    return (
      <div className="xb-line">
        <span>{text(block.slider, 80)}</span>
        <Slide
          label={text(block.slider, 80)}
          value={number(block.value)}
          max={max}
          say={(v) => v.toFixed(max > 10 ? 0 : 2)}
          onChange={(v) => call(id, callOf(block.onChange), v)}
        />
      </div>
    );
  }
  if (block.bar !== undefined)
    return (
      <div className="xb-bar">
        <span>
          {text(block.label, 80)}
          <em>{text(block.side, 30)}</em>
        </span>
        <i style={{ width: `${Math.min(1, Math.max(0, number(block.bar))) * 100}%` }} />
      </div>
    );
  if (block.canvas !== undefined) return <Drawing id={id} block={block} />;
  if (Array.isArray(block.list))
    return (
      <ul className="xb-list">
        {(block.list as Block[]).slice(0, 300).map((item, i) => {
          const press = callOf(item.onPress);
          const inside = (
            <>
              {item.cover !== undefined && <Cover src={cover(item.cover)} size={36} />}
              <span className="next-t">
                <b>{text(item.title, 160)}</b>
                {item.sub !== undefined && <small>{text(item.sub, 160)}</small>}
              </span>
              {item.side !== undefined && <span className="song-time">{text(item.side, 30)}</span>}
            </>
          );
          return (
            <li key={i}>
              {press ? (
                <button type="button" className="next" onClick={() => call(id, press)}>
                  {inside}
                </button>
              ) : (
                <div className="next">{inside}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  if (Array.isArray(block.songs)) return <Songs id={id} block={block} />;
  if (Array.isArray(block.columns)) {
    const all = (block.columns as unknown[]).slice(0, 6);
    const parts = Array.isArray(block.widths) ? (block.widths as unknown[]) : [];
    const columns = all.map(
      (_, i) => `minmax(0, ${Math.min(12, Math.max(0.2, number(parts[i], 1)))}fr)`,
    );
    return (
      <div className="xb-columns" style={{ gridTemplateColumns: columns.join(" ") }}>
        {all.map((part, i) => (
          <div key={i} className="xb">
            <Blocks id={id} blocks={[part].flat().filter(Boolean) as Block[]} />
          </div>
        ))}
      </div>
    );
  }
  if (Array.isArray(block.box))
    return (
      <div
        className="xb xb-box"
        data-color={text(block.color, 10) || undefined}
        style={{ padding: Math.min(60, Math.max(0, number(block.pad, 16))) }}
      >
        <Blocks id={id} blocks={block.box as Block[]} />
      </div>
    );
  if (Array.isArray(block.grid))
    return (
      <div
        className="cards xb-grid"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(${Math.min(400, Math.max(80, number(block.size, 150)))}px, 1fr))`,
        }}
      >
        {(block.grid as Block[]).slice(0, 300).map((item, i) => (
          <button
            key={i}
            type="button"
            className="card card-open"
            disabled={!callOf(item.onPress)}
            onClick={() => call(id, callOf(item.onPress))}
          >
            {item.icon ? (
              <span className="cover xb-sign">
                <ExtIcon name={text(item.icon)} size={34} />
              </span>
            ) : (
              <Cover src={cover(item.cover)} shown={200} />
            )}
            <b>{text(item.title, 160)}</b>
            {item.sub !== undefined && <small>{text(item.sub, 160)}</small>}
          </button>
        ))}
      </div>
    );
  if (block.image !== undefined) {
    const src = text(block.image, 2_000_000);
    const own = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[\w+/=]+$/.test(src);
    const height = Math.min(900, Math.max(16, number(block.height, 180)));
    return own ? (
      <img
        className="xb-image"
        src={src}
        alt={text(block.label, 200)}
        style={{ height, borderRadius: block.round ? "50%" : undefined }}
      />
    ) : (
      <Cover src={cover(src)} size={height} round={!!block.round} />
    );
  }
  if (Array.isArray(block.tabs)) {
    const all = (block.tabs as unknown[]).slice(0, 8).map((t) => text(t, 40));
    return (
      <Tabs
        label={text(block.label, 80) || "Choice"}
        value={text(block.value, 40) || all[0]}
        options={all.map((t) => [t, t])}
        onChange={(v) => call(id, callOf(block.onChange), v)}
      />
    );
  }
  if (block.select !== undefined) {
    const all = (Array.isArray(block.options) ? block.options : []).slice(0, 200);
    return (
      <label className="xb-line">
        <span>{text(block.select, 80)}</span>
        <select
          value={text(block.value, 200)}
          onChange={(e) => call(id, callOf(block.onChange), e.target.value)}
        >
          {all.map((o) => {
            const v = text(o, 200);
            return <option key={v}>{v}</option>;
          })}
        </select>
      </label>
    );
  }
  if (block.code !== undefined) return <pre className="xb-code">{text(block.code, 20_000)}</pre>;
  if (block.number !== undefined)
    return (
      <div className="xb-number">
        <b>{text(block.number, 24)}</b>
        <span>{text(block.label, 80)}</span>
      </div>
    );
  if (block.gap !== undefined)
    return typeof block.gap === "number" ? (
      <span style={{ height: Math.min(200, Math.max(0, block.gap)) }} />
    ) : (
      <hr className="xb-gap" />
    );
  return null;
}

export function Blocks({ id, blocks }: { id: string; blocks: Block[] }) {
  return blocks.map((block, i) =>
    block && typeof block === "object" ? <One key={i} id={id} block={block} /> : null,
  );
}
