import { HeartIcon } from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent,
} from "react";
import { Mark } from "@/components/Mark";
import { Column } from "@/components/over/Column";
import { BAND, Lane, TINY, WHOLE } from "@/components/over/Lane";
import { Timeline, Transport, Volume } from "@/components/PlayerBar";
import { useCoverColors } from "@/components/Room";
import { usePalette } from "@/lib/hooks";
import { names } from "@/lib/names";
import { OVER, shelvesOf } from "@/lib/over-look";
import type { Disc, LaneId, Now, Said, Told } from "@/lib/overlay";
import type { Palette } from "@/lib/palette";
import { useCurrent, usePlayer } from "@/lib/player";
import { installSlime } from "@/lib/stick";
import { toast, useUi } from "@/lib/ui";
import { glow } from "@/screens/parts";

const real = "zoundtrackOverlay" in globalThis;
const say = (message: Said | { say: "main" }) => {
  if (real) invoke("overlay_say", { message }).catch(() => {});
};
const hide = () => real && invoke("overlay_hide").catch(() => {});

const WIDE = 1800;
const HIGH = 1000;
const NAMES: Record<LaneId, string> = {
  queue: "Queue",
  lists: "Playlists",
  liked: "Liked songs",
  songs: "Songs",
  more: "Playlists, albums and artists",
};
const FOUND: LaneId[] = ["songs", "more"];
const NONE: Disc[] = [];
type Places = Partial<Record<LaneId, number>>;

function takeOver() {
  usePlayer.setState({
    toggle: () => say({ say: "toggle" }),
    skip: () => say({ say: "next" }),
    previous: () => say({ say: "previous" }),
    mute: () => {
      usePlayer.setState((s) => ({ muted: !s.muted }));
      say({ say: "mute" });
    },
    seek: (to) => {
      usePlayer.setState({ base: to, since: performance.now() / 1000 });
      say({ say: "seek", to });
    },
    setVolume: (volume) => {
      usePlayer.setState({ volume, muted: false });
      say({ say: "volume", to: volume });
    },
    like: () => say({ say: "like" }),
  });
}
function hearNow(now: Now) {
  const late = now.playing && !now.stalled ? Math.max(0, Date.now() - now.sent) / 1000 : 0;
  const { queue } = usePlayer.getState();
  const same = queue.songs.length === 1 && queue.songs[0].id === now.song?.id;
  usePlayer.setState({
    queue: same ? queue : { songs: now.song ? [now.song] : [], at: 0, original: null },
    playing: now.playing,
    stalled: now.stalled,
    base: now.at + late,
    since: performance.now() / 1000,
    volume: now.volume,
    muted: now.muted,
    liked: new Set(now.liked && now.song ? [now.song.id] : []),
  });
}

function useZoom(open: boolean, percent: number) {
  const [zoom, setZoom] = useState(1);
  const [size, setSize] = useState({ wide: innerWidth, high: innerHeight });
  const now = useRef(1);
  useLayoutEffect(() => {
    const measure = () => {
      setSize({ wide: innerWidth, high: innerHeight });
      if (!real || !innerWidth) return;
      const [w, h] = [innerWidth * now.current, innerHeight * now.current];
      const fits = Math.min(2.6, Math.max(0.8, Math.min(w / WIDE, h / HIGH)));
      const want = Math.round(fits * (percent / 100) * 50) / 50;
      if (want === now.current) return;
      now.current = want;
      setZoom(want);
      invoke("overlay_zoom", { zoom: want }).catch(() => {});
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [percent]);
  useLayoutEffect(() => setSize({ wide: innerWidth, high: innerHeight }), [open]);
  return { zoom, ...size };
}

function Light({ cover, x, y }: { cover: string | null; x: number; y: number }) {
  const palette = usePalette(cover);
  const [layers, setLayers] = useState<{ id: number; palette: Palette }[]>([{ id: 0, palette }]);
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setLayers((old) =>
          old.at(-1)?.palette === palette
            ? old
            : [...old.slice(-1), { id: (old.at(-1)?.id ?? 0) + 1, palette }],
        ),
      110,
    );
    return () => clearTimeout(timer);
  }, [palette]);
  return (
    <div className="over-light" style={{ "--lx": `${x}px`, "--ly": `${y}px` } as CSSProperties}>
      {layers.map((l) => (
        <i key={l.id} style={glow(l.palette.glow)} />
      ))}
    </div>
  );
}

const read = () => new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function Clock() {
  const [time, setTime] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setTime(read()), 2000);
    return () => clearInterval(timer);
  }, []);
  return <time className="over-clock">{time}</time>;
}

function Act({ keys, run, children }: { keys: string[]; run: () => void; children: ReactNode }) {
  return (
    <button type="button" className="over-act" tabIndex={-1} onClick={run}>
      {children}
      <span>
        {keys.map((k) => (
          <kbd key={k}>{k}</kbd>
        ))}
      </span>
    </button>
  );
}

function when(by: number, now: { playing: boolean; stalled: boolean }) {
  if (by === 0) return now.stalled ? "Loading" : now.playing ? "Playing now" : "Paused";
  if (by === 1) return "Up next";
  if (by > 1) return `In ${by} songs`;
  return "Played before";
}

export function OverlayWindow() {
  const [open, setOpen] = useState(!real);
  const [round, setRound] = useState(0);
  const [told, setTold] = useState<Told>({});
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<LaneId | null>(null);
  const [places, setPlaces] = useState<Places>({});
  const field = useRef<HTMLInputElement>(null);
  const how = told.look?.over ?? OVER;
  const { arrange } = how;
  const { zoom, wide, high } = useZoom(open, how.size);
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const stalled = usePlayer((s) => s.stalled);
  const volume = usePlayer((s) => s.volume);
  useCoverColors(song?.album.cover ?? null);

  useEffect(() => {
    useUi.setState({ goOn: false });
    takeOver();
    const stop = installSlime();
    const take = ({ open, now, word, ...rest }: Told) => {
      if (now) hearNow(now);
      if (word) toast(word);
      if (rest.look) {
        useUi.setState({ motion: rest.look.calm ? "calm" : "lively", pace: rest.look.pace });
        const { style, dataset } = document.documentElement;
        dataset.motion = rest.look.calm ? "calm" : "lively";
        dataset.pace = String(rest.look.pace);
        style.setProperty("--font", rest.look.font);
        style.setProperty("--r-cover", rest.look.corner);
        if (rest.look.accent) style.setProperty("--accent", rest.look.accent);
        else style.removeProperty("--accent");
      }
      if (Object.keys(rest).length) setTold((old) => ({ ...old, ...rest }));
      if (open) {
        setText("");
        setChosen(null);
        setPlaces({});
        setRound((n) => n + 1);
        setOpen(true);
      } else if (open === false) {
        setOpen(false);
        setTimeout(hide, 110);
      }
    };
    document.documentElement.dataset.theme = "room";
    document.documentElement.toggleAttribute("data-over", true);
    if (!real) return stop;
    const heard = listen<Told>("tell", (e) => take(e.payload));
    heard.then(() => invoke("overlay_ready"));
    return () => {
      stop?.();
      heard.then((off) => off());
    };
  }, []);

  const searching = text.trim() !== "";
  const { queue, lists = NONE, liked = NONE, extra = [], found, look } = told;
  const shelves: Record<LaneId, Disc[]> = {
    queue: queue?.discs ?? NONE,
    lists,
    liked,
    songs: found?.songs ?? NONE,
    more: found?.more ?? NONE,
    ...Object.fromEntries(extra.map((e) => [e.id, e.discs])),
  };
  const nameOf = (l: LaneId) => NAMES[l] ?? extra.find((e) => e.id === l)?.name ?? "";
  const home = shelvesOf(
    how.shelves,
    extra.map((e) => e.id),
  ).flatMap((s) => (s.off ? [] : s.id));
  const lanes = (searching ? FOUND : home).filter((l) => shelves[l].length > 0);
  const lane = chosen && lanes.includes(chosen) ? chosen : lanes[0];
  const nowAt = queue ? queue.at - queue.from : 0;
  const frontOf = (l: LaneId) => {
    const at = places[l] ?? (l === "queue" ? nowAt : 0);
    return Math.min(shelves[l].length - 1, Math.max(0, at));
  };
  const front = lane ? frontOf(lane) : 0;
  const disc = lane ? shelves[lane][front] : undefined;

  const before = useRef(nowAt);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = nowAt;
    setPlaces((p) => (p.queue === was ? { ...p, queue: undefined } : p));
  }, [nowAt]);

  const to = (l: LaneId, at: number) => {
    setChosen(l);
    setPlaces((p) => ({ ...p, [l]: l === "queue" && at === nowAt ? undefined : at }));
  };
  const step = (by: number) => {
    if (!lane) return;
    to(lane, Math.min(shelves[lane].length - 1, Math.max(0, front + by)));
  };
  const climb = (by: number) => {
    const next = lanes[lanes.indexOf(lane) + by];
    if (next) setChosen(next);
  };

  const act = useCallback(
    (what: "play" | "after" | "later" | "drop", l: LaneId | undefined, at: number, d?: Disc) => {
      if (!l || !d) return;
      say({ say: what, lane: l, id: d.id, at: l === "queue" ? at + (told.queue?.from ?? 0) : at });
    },
    [told.queue?.from],
  );
  const play = (l: LaneId | undefined, at: number) => {
    if (!l) return;
    act("play", l, at, shelves[l][at]);
    if (look?.goes) return setTimeout(() => leave(), 260);
    if (l !== "queue") {
      setText("");
      setChosen("queue");
      setPlaces((p) => ({ ...p, queue: undefined }));
    }
  };
  const leave = () => {
    setOpen(false);
    setTimeout(hide, 110);
  };

  const wanted = text.trim();
  useEffect(() => {
    if (!wanted) return;
    say({ say: "search", text: wanted, far: false });
    const timer = setTimeout(() => say({ say: "search", text: wanted, far: true }), 260);
    return () => clearTimeout(timer);
  }, [wanted]);
  useEffect(() => {
    setChosen(null);
    setPlaces((p) => ({ ...p, songs: 0, more: 0 }));
  }, [wanted]);
  const nothing =
    searching && lanes.length === 0
      ? found?.text === wanted && !found.busy
        ? `Nothing found for “${wanted}”`
        : "Looking"
      : !searching && lanes.length === 0 && queue && told.lists && told.liked
        ? "Nothing on the shelves yet. Type to find a song."
        : null;

  const press = (e: KeyboardEvent) => {
    if (e.isComposing || !open) return;
    const { key, ctrlKey, shiftKey } = e;
    const inside = document.activeElement?.getAttribute("role") === "slider";
    const run = ((): (() => void) | null => {
      if (key === "Escape") return () => (text ? setText("") : leave());
      if (key === "Enter") {
        const what = ctrlKey ? "later" : shiftKey ? "after" : null;
        return () => (what ? act(what, lane, front, disc) : play(lane, front));
      }
      if (ctrlKey) {
        const { toggle: _, skip, previous, setVolume } = usePlayer.getState();
        const turn = (by: number) => () => setVolume(Math.min(1, Math.max(0, volume + by)));
        const how: Record<string, () => void> = {
          ArrowRight: () => skip(),
          ArrowLeft: previous,
          ArrowUp: turn(0.05),
          ArrowDown: turn(-0.05),
          l: () => usePlayer.getState().like(""),
        };
        return how[key] ?? null;
      }
      if (inside && key.startsWith("Arrow")) return null;
      const list = arrange === "side";
      const how: Record<string, () => void> = {
        ArrowRight: () => (list ? climb(1) : step(1)),
        ArrowLeft: () => (list ? climb(-1) : step(-1)),
        ArrowDown: () => (list ? step(1) : climb(1)),
        ArrowUp: () => (list ? step(-1) : climb(-1)),
        PageDown: () => step(6),
        PageUp: () => step(-6),
      };
      if (how[key]) return how[key];
      if (text) return null;
      if (key === " ") return () => usePlayer.getState().toggle();
      if (key === "Home") return () => step(-9999);
      if (key === "End") return () => step(9999);
      if (key === "Delete" && lane === "queue" && front > nowAt)
        return () => act("drop", lane, front, disc);
      return null;
    })();
    if (run) {
      e.preventDefault();
      return run();
    }
    if (key.length === 1 && !ctrlKey && !e.metaKey) field.current?.focus();
  };
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    const down = (e: KeyboardEvent) => pressRef.current(e);
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open, round]);

  const left = Math.round(Math.min(300, Math.max(120, wide * 0.125)));
  const on = lanes.indexOf(lane);
  const band = arrange === "strip";
  const sizes = band ? BAND : WHOLE;
  const foot = how.hints ? 64 : 36;
  const floor = foot + (how.player ? 54 : 0);
  const top = band
    ? high - floor - 42 - sizes.big
    : on > 0
      ? Math.max(284, Math.round(high * 0.284))
      : Math.round(high * 0.206);
  const under = top + sizes.big + 174;
  const topOf = (i: number) =>
    i === on || band
      ? top
      : i < on
        ? top - (on - i) * (TINY + 58)
        : under + (i - on - 1) * (TINY + 55);
  const away = (i: number) =>
    band ? i !== on : topOf(i) < 104 || topOf(i) + TINY > high - (floor + 6);
  const wheel = useRef(0);
  const total = useMemo(
    () => (queue && queue.total > 1 ? `${queue.at + 1} of ${queue.total}` : undefined),
    [queue],
  );
  const keep = (e: PointerEvent) => {
    if (!(e.target as Element).closest("input, [role=slider]")) e.preventDefault();
  };
  const beside = (e: MouseEvent) => {
    if (!(e.target as Element).closest("button, input, label, .over-bar, .over-info")) leave();
  };

  const turn = (e: WheelEvent) => {
    wheel.current += e.deltaY + e.deltaX;
    if (Math.abs(wheel.current) < 60) return;
    step(Math.sign(wheel.current));
    wheel.current = 0;
  };

  const head = (
    <header className="over-top">
      <input
        ref={field}
        className="over-field"
        aria-label="Search"
        placeholder="Type to find a song"
        spellCheck={false}
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() =>
          open &&
          requestAnimationFrame(() => {
            if (document.activeElement === document.body) field.current?.focus();
          })
        }
      />
      {how.clock && <Clock />}
    </header>
  );
  const tabs = (
    <nav className="over-tabs" aria-label="Shelves">
      {lanes.map((l) => (
        <button
          key={l}
          type="button"
          tabIndex={-1}
          aria-current={l === lane || undefined}
          onClick={() => setChosen(l)}
        >
          {l === "more" ? "More" : nameOf(l)}
          {l === "queue" && total && <span>{total}</span>}
        </button>
      ))}
    </nav>
  );
  const about = lane === "queue" ? when(front - nowAt, { playing, stalled }) : disc?.note;
  const acts = lane && disc && (
    <div className="over-acts">
      <Act keys={["Enter"]} run={() => play(lane, front)}>
        {lane === "queue" && front === nowAt ? (playing ? "Pause" : "Go on") : "Play"}
      </Act>
      {!(lane === "queue" && front <= nowAt + 1) && (
        <Act keys={["Shift", "Enter"]} run={() => act("after", lane, front, disc)}>
          Play next
        </Act>
      )}
      {lane !== "queue" && (
        <Act keys={["Ctrl", "Enter"]} run={() => act("later", lane, front, disc)}>
          Add to queue
        </Act>
      )}
      {lane === "queue" && front > nowAt && (
        <Act keys={["Del"]} run={() => act("drop", lane, front, disc)}>
          Take out
        </Act>
      )}
    </div>
  );
  const bar = how.player && (
    <footer className="over-bar">
      <Transport />
      <div className="over-song">
        <b dir="auto">{song?.title ?? "Nothing plays"}</b>
        <span dir="auto">{song ? names(song.artists) : "Pick something above"}</span>
      </div>
      <Timeline />
      <LikeKey id={song?.id} />
      <Volume />
    </footer>
  );
  const list = arrange === "side";
  const hints = how.hints && (
    <div className="over-keys">
      <Hint keys={list ? ["↑", "↓"] : ["←", "→"]}>Browse</Hint>
      <Hint keys={list ? ["←", "→"] : ["↑", "↓"]}>Shelves</Hint>
      {!list && (
        <>
          <Hint keys={["Space"]}>Pause</Hint>
          <Hint keys={["Ctrl", "←", "→"]}>Skip</Hint>
          <Hint keys={["Ctrl", "↑", "↓"]}>Volume</Hint>
        </>
      )}
      <button
        type="button"
        tabIndex={-1}
        className="over-main"
        onClick={() => {
          say({ say: "main" });
          leave();
        }}
      >
        <Mark size={13} />
        {list ? "Open" : "Open Zoundtrack"}
      </button>
      <button type="button" tabIndex={-1} className="over-back" onClick={leave}>
        <kbd>Esc</kbd>
        Back
      </button>
    </div>
  );
  const lightAt = list
    ? [how.edge === "left" ? 230 : wide - 230, high * 0.34]
    : [left + sizes.big / 2, top + sizes.big / 2];

  return (
    <main
      className="over"
      data-open={open || undefined}
      data-arrange={arrange}
      data-edge={list ? how.edge : undefined}
      data-look={look?.theme}
      data-thin={how.dark < 65 || undefined}
      style={
        {
          "--left": `${left}px`,
          "--foot": `${foot}px`,
          "--top": `${top}px`,
          "--dark": how.dark / 100,
          "--over-ground": look?.ground ?? undefined,
        } as CSSProperties
      }
      onMouseDown={(e) => keep(e as unknown as PointerEvent)}
      onClick={beside}
    >
      {look?.css && <style>{look.css}</style>}
      <div className="over-ground">
        {how.light && (
          <Light cover={disc?.cover ?? song?.album.cover ?? null} x={lightAt[0]} y={lightAt[1]} />
        )}
      </div>
      {list ? (
        <aside className="over-side">
          {head}
          {tabs}
          {disc && lane ? (
            <div className="over-lanes" onWheel={turn}>
              <Column
                name={nameOf(lane)}
                discs={shelves[lane]}
                front={front}
                plays={lane === "queue" ? nowAt : -1}
                playing={open && playing}
                zoom={zoom}
                round={round}
                onPick={(at) => (at === front ? play(lane, at) : to(lane, at))}
              />
            </div>
          ) : (
            <p className="over-none">{nothing}</p>
          )}
          {disc && (
            <section className="over-info" aria-live="polite">
              {about && <i>{about}</i>}
              {acts}
            </section>
          )}
          {bar}
          {hints}
        </aside>
      ) : (
        <>
          {head}
          {band && tabs}
          <div className="over-lanes" onWheel={turn}>
            {lanes.map((l, i) => (
              <Lane
                key={l}
                name={nameOf(l)}
                total={l === "queue" ? total : undefined}
                discs={shelves[l]}
                front={frontOf(l)}
                plays={l === "queue" ? nowAt : -1}
                playing={open && playing}
                on={i === on}
                top={topOf(i)}
                gone={away(i)}
                wide={wide}
                left={left}
                zoom={zoom}
                round={round}
                sizes={sizes}
                onPick={(at) => (i === on ? play(l, at) : to(l, at))}
              />
            ))}
          </div>
          {disc && lane ? (
            <section
              className="over-info"
              style={band ? undefined : { top: top + sizes.big + 26 }}
              aria-live="polite"
            >
              <h1 dir="auto">{disc.title}</h1>
              <div className="over-line">
                <span dir="auto">{disc.sub}</span>
                {about && <i>{about}</i>}
                {acts}
              </div>
            </section>
          ) : (
            <p className="over-none" style={{ top: top + 60 }}>
              {nothing}
            </p>
          )}
          {bar}
          {hints}
        </>
      )}
      <Words />
    </main>
  );
}

function Hint({ keys, children }: { keys: string[]; children: ReactNode }) {
  return (
    <span>
      {keys.map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
      {children}
    </span>
  );
}

function LikeKey({ id }: { id?: string }) {
  const on = usePlayer((s) => !!id && s.liked.has(id));
  return (
    <button
      type="button"
      className="ibtn over-like"
      tabIndex={-1}
      data-on={on || undefined}
      aria-pressed={on}
      aria-label={on ? "Remove from liked songs" : "Like"}
      title={on ? "Remove from liked songs  Ctrl L" : "Like  Ctrl L"}
      disabled={!id}
      onClick={() => usePlayer.getState().like("")}
    >
      <HeartIcon size={21} weight={on ? "fill" : "light"} />
    </button>
  );
}

function Words() {
  const toasts = useUi((s) => s.toasts);
  return (
    <div className="over-words" role="status">
      {toasts.slice(-1).map((t) => (
        <p key={t.id}>{t.text}</p>
      ))}
    </div>
  );
}
