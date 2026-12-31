import { type CSSProperties, Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { Artists } from "@/components/Artists";
import { Cover } from "@/components/Cover";
import { carryShelf, shelfMenu } from "@/components/cardMenu";
import { Dots } from "@/components/Dots";
import { HubButton } from "@/components/Hub";
import { LiveLine } from "@/components/lyrics/LiveLine";
import { HomeMark } from "@/components/Mark";
import { Timeline } from "@/components/PlayerBar";
import { RailLists, RailPlaces } from "@/components/Rail";
import { Lyrics, QueueList, SidePane } from "@/components/SidePane";
import { Sleeve } from "@/components/Sleeve";
import { Spectrum } from "@/components/Spectrum";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { menuAt, Slide } from "@/components/ui";
import { Blocks } from "@/ext/Blocks";
import { useExtensions } from "@/ext/host";
import { grab, useTake } from "@/lib/drag";
import { type Box, type Frame, missing, shrink } from "@/lib/frame";
import { go, same, useRoute } from "@/lib/nav";
import { useTheme } from "@/lib/own-themes";
import { useCurrent, usePlayer } from "@/lib/player";
import { routeOf, type Shelf, useShelf } from "@/lib/shelf";
import { useUi } from "@/lib/ui";
import { faceOf, takeOf } from "@/screens/Library";
import { themeOf } from "@/themes";
import { Photo } from "./Cinema";
import { Main, Nav, SongText, Step } from "./kit";
import { Road } from "./Neon";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

function ListName({ list }: { list: Shelf }) {
  const on = same(useRoute(), routeOf(list));
  const falls = useTake(`names ${list.id}`, takeOf(list) ?? null);
  return (
    <button
      type="button"
      title={list.title}
      aria-current={on ? "page" : undefined}
      onClick={() => go(routeOf(list))}
      onContextMenu={menuAt(() => shelfMenu(list))}
      onPointerDown={(e) => grab(e, () => carryShelf(list))}
      {...falls}
    >
      {faceOf(list, 30, 30) ?? <Cover src={list.cover} size={30} />}
      <span>{list.title}</span>
    </button>
  );
}

function Clock({ date }: { date?: boolean }) {
  const say = () =>
    date
      ? new Date().toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })
      : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const [now, setNow] = useState(say);
  useEffect(() => {
    const timer = setInterval(() => setNow(say()), 5000);
    return () => clearInterval(timer);
  }, [date]);
  return <span className={date ? "free-date" : "free-clock"}>{now}</span>;
}

function Loud() {
  const volume = usePlayer((s) => (s.muted ? 0 : s.volume));
  return (
    <span className="free-volume">
      <Slide
        label="Volume"
        value={volume}
        say={(v) => `${Math.round(v * 100)} %`}
        live
        onChange={usePlayer.getState().setVolume}
      />
    </span>
  );
}

function Panel({ of }: { of: string }) {
  const [ext, name] = of.split("/");
  const panel = useExtensions((s) =>
    s.running[ext]?.panels.find((p) => p.title === name || p.id === name),
  );
  if (!panel) return null;
  return (
    <div className="xb free-panel">
      <Blocks id={ext} blocks={panel.blocks} />
    </div>
  );
}

function Part({ part, children }: { part: string; children: ReactNode }) {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const side = useUi((s) => s.side);
  const lists = useShelf();
  const { Art = Sleeve } = themeOf(useTheme());
  const cover = song?.album.cover ?? null;
  if (part.startsWith("text:")) return <span className="free-text">{part.slice(5)}</span>;
  if (part.startsWith("panel:")) return <Panel of={part.slice(6)} />;
  switch (part) {
    case "page":
      return <Sheet>{children}</Sheet>;
    case "side":
      return <SidePane />;
    case "mark":
      return (
        <span className="free-mark">
          <HomeMark size={24} />
        </span>
      );
    case "name":
      return <b className="free-name">Zoundtrack</b>;
    case "ways":
      return <Ways />;
    case "search":
      return <SearchButton text="Search" />;
    case "hub":
      return <HubButton />;
    case "window":
      return <WindowKeys />;
    case "places":
      return <Nav icons />;
    case "icons":
      return <RailPlaces />;
    case "playlists":
      return (
        <div className="rail-lists">
          <RailLists />
        </div>
      );
    case "names":
      return (
        <nav className="free-names" aria-label="Playlists">
          {lists.map((list) => (
            <ListName key={list.id} list={list} />
          ))}
        </nav>
      );
    case "cover":
      return (
        <button
          type="button"
          className="free-cover"
          aria-label="Now playing"
          onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
        >
          <Cover src={cover} shown={90} />
        </button>
      );
    case "art":
      return (
        <button
          type="button"
          className="free-art"
          data-tilts=""
          data-web-slot={song ? "" : undefined}
          aria-label={song ? `Open ${song.album.title}` : "Nothing plays"}
          disabled={!song}
          onClick={() => song && go({ at: "album", id: song.album.id })}
        >
          <Art cover={cover} playing={playing} />
        </button>
      );
    case "song":
      return <SongText />;
    case "title":
      return (
        <div className="free-title">
          <b title={song?.title}>{song?.title ?? "Pick something to play"}</b>
          <span>{song && <Artists of={song.artists} />}</span>
        </div>
      );
    case "like":
      return <Like />;
    case "keys":
      return (
        <div className="free-keys">
          <Step way="previous" />
          <Main size={20} />
          <Step way="next" />
        </div>
      );
    case "timeline":
      return <Timeline />;
    case "tools":
      return (
        <div className="free-tools" data-slime="row">
          <Tools />
        </div>
      );
    case "volume":
      return <Loud />;
    case "queue":
      return (
        <section className="free-pane" aria-label="Queue">
          <h2>Queue</h2>
          <div className="side-body">
            {song ? <QueueList /> : <p className="side-empty">Nothing in the queue.</p>}
          </div>
        </section>
      );
    case "lyrics":
      return (
        <section className="free-pane" aria-label="Lyrics">
          <h2>Lyrics</h2>
          <div className="side-body" data-tab="lyrics">
            {song && <Lyrics key={song.id} song={song} />}
          </div>
        </section>
      );
    case "line":
      return <div className="free-line">{song && <LiveLine song={song} />}</div>;
    case "spectrum":
      return <Spectrum className="free-spectrum" slow />;
    case "dots":
      return <Dots cover={cover} across={30} live round className="free-dots" />;
    case "clock":
      return <Clock />;
    case "date":
      return <Clock date />;
    case "gap":
      return <span className="free-gap" data-tauri-drag-region />;
  }
  return null;
}

function useNarrow() {
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(() => innerWidth < 1100);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setNarrow(el.clientWidth < 1100));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [box, narrow] as const;
}

const styleOf = (name: string, box: Box): CSSProperties => ({
  gridArea: name,
  flexDirection: box.way,
  gap: box.gap,
  padding: box.pad,
  justifyContent: {
    start: "flex-start",
    center: "center",
    end: "flex-end",
    between: "space-between",
  }[box.align],
});

export function FreeFrame({ frame, children }: FrameProps & { frame: Frame }) {
  const [box, narrow] = useNarrow();
  const side = useUi((s) => s.side);
  const base = useTheme();
  const wide = narrow ? (frame.small ?? shrink(frame)) : frame;
  const now = side ? wide : shrink(wide, (p) => p === "side");
  const lost = missing(now);
  return (
    <div
      ref={box}
      className="frame free"
      data-base={base}
      style={{
        gridTemplateColumns: now.columns,
        gridTemplateRows: now.rows,
        gridTemplateAreas: now.areas.map((l) => `"${l}"`).join(" "),
        gap: now.gap,
        padding: now.pad,
      }}
    >
      {base === "cinema" && <Photo />}
      {base === "neon" && <Road />}
      {Object.entries(now.boxes).map(([name, one]) => {
        const parts = side ? one.parts : one.parts.filter((p) => p !== "side");
        if (!parts.length && one.parts.length) return null;
        return (
          <div
            key={name}
            className={`free-box free-${name} ${one.look === "pane" ? "glass" : ""}`}
            data-look={one.look}
            data-way={one.way}
            data-align={one.align}
            data-holds={
              parts.includes("page") ? "page" : parts.includes("side") ? "side" : undefined
            }
            data-tauri-drag-region={parts.includes("page") ? undefined : true}
            style={styleOf(name, one)}
          >
            {parts.map((part, i) => (
              <Fragment key={`${part} ${i}`}>
                <Part part={part}>{children}</Part>
              </Fragment>
            ))}
          </div>
        );
      })}
      {lost.length > 0 && (
        <div className="free-rescue">
          {lost.includes("hub") && <HubButton />}
          {lost.includes("window") && <WindowKeys />}
        </div>
      )}
      <Edges />
    </div>
  );
}

export function FrameMini({ frame }: { frame: Omit<Frame, "small"> }) {
  return (
    <span
      className="frame-mini"
      aria-hidden="true"
      style={{
        gridTemplateColumns: frame.columns.replace(/(\d+)px/g, (_, n) => `${Math.round(n / 12)}px`),
        gridTemplateRows: frame.rows.replace(
          /(\d+)px/g,
          (_, n) => `${Math.max(5, Math.round(n / 9))}px`,
        ),
        gridTemplateAreas: frame.areas.map((l) => `"${l}"`).join(" "),
      }}
    >
      {Object.entries(frame.boxes).map(([name, box]) => (
        <i
          key={name}
          style={{ gridArea: name }}
          data-look={box.look}
          data-holds={
            box.parts.includes("page") ? "page" : box.parts.includes("art") ? "art" : undefined
          }
        />
      ))}
    </span>
  );
}
