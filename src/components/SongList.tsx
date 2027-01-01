import { ArrowUpIcon, PauseIcon, PlayIcon, XIcon } from "@phosphor-icons/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { onSlow } from "@/lib/clock";
import { grab, type Load, useTake } from "@/lib/drag";
import { count, date, time } from "@/lib/format";
import type { By, Sorting } from "@/lib/order";
import { useCurrent, usePlayer } from "@/lib/player";
import {
  type Extra,
  keyOf,
  onPage,
  pick,
  selectNone,
  setSelected,
  useSelected,
} from "@/lib/select";
import { calm } from "@/lib/stick";
import type { Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { Artists, Link } from "./Artists";
import { Cover } from "./Cover";
import { Like } from "./Like";
import { songMenu } from "./songMenu";
import { type MenuEntry, RightClick } from "./ui";

const HEIGHT = { roomy: 56, dense: 34 };
export type Columns = "album" | "list" | "short" | "artist";

const BEATS = [0.9, 0.65, 0.78];
function Bars() {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (calm()) return;
    let at = 0;
    return onSlow((seconds) => {
      at += seconds;
      for (const [i, bar] of [...(box.current?.children ?? [])].entries()) {
        const tall = 0.625 - 0.375 * Math.cos((at / BEATS[i] + i * 0.6) * Math.PI);
        (bar as HTMLElement).style.transform = `scaleY(${tall.toFixed(2)})`;
      }
    });
  }, []);
  return (
    <span ref={box} className="bars" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

function Head({
  by,
  className,
  sorting,
  onSort,
  children,
}: {
  by: By;
  className?: string;
  sorting?: Sorting;
  onSort?: (by: By) => void;
  children: string;
}) {
  const on = sorting?.by === by;
  if (!onSort)
    return (
      <span role="columnheader" className={className}>
        {children}
      </span>
    );
  return (
    <span
      role="columnheader"
      className={className}
      aria-sort={on ? (sorting.down ? "descending" : "ascending") : "none"}
    >
      <button
        type="button"
        className="songs-by"
        data-on={on || undefined}
        onClick={() => onSort(by)}
      >
        {children}
        <ArrowUpIcon size={12} data-down={(on && sorting.down) || undefined} />
      </button>
    </span>
  );
}

function AlbumLink({ song }: { song: Song }) {
  return <Link to={{ at: "album", id: song.album.id }}>{song.album.title}</Link>;
}

function Row({
  song,
  at,
  columns,
  guests,
  now,
  playing,
  liked,
  selected,
  here,
  roomy,
  onPlay,
}: {
  song: Song;
  at: number;
  columns: Columns;
  guests: boolean;
  now: boolean;
  playing: boolean;
  liked: boolean;
  selected: boolean;
  here: boolean;
  roomy: boolean;
  onPlay: () => void;
}) {
  const press = () => (now ? usePlayer.getState().toggle() : onPlay());
  return (
    <div
      role="row"
      aria-rowindex={at + 1}
      aria-selected={selected}
      tabIndex={here ? 0 : -1}
      data-at={at}
      data-picked={selected || undefined}
      data-now={now || undefined}
      className="song"
      onDoubleClick={(e) => !(e.target as HTMLElement).closest("button, a") && press()}
    >
      <span role="gridcell" className="song-n">
        {now && playing ? <Bars /> : <span>{columns === "album" ? song.number : at + 1}</span>}
        <button
          type="button"
          tabIndex={-1}
          aria-label={now && playing ? "Pause" : `Play ${song.title}`}
          onClick={press}
        >
          {now && playing ? (
            <PauseIcon size={14} weight="fill" />
          ) : (
            <PlayIcon size={14} weight="fill" />
          )}
        </button>
      </span>
      <span role="gridcell" className="song-title">
        {columns !== "album" && (
          <Cover src={song.album.cover} size={roomy ? 40 : 26} className="cover-xs" />
        )}
        <span className="song-names">
          <span>
            <b title={song.title}>{song.title}</b>
            {song.explicit && (
              <abbr title="Explicit" className="song-e">
                E
              </abbr>
            )}
          </span>
          {roomy && (columns !== "album" || song.artists.length > 1) && (
            <small>
              {columns === "artist" ? (
                <AlbumLink song={song} />
              ) : (
                <Artists of={columns === "album" ? song.artists.slice(1) : song.artists} />
              )}
            </small>
          )}
        </span>
      </span>
      {guests && !roomy && (
        <span role="gridcell" className="song-dim">
          {columns === "artist" ? (
            <AlbumLink song={song} />
          ) : (
            <Artists of={columns === "album" ? song.artists.slice(1) : song.artists} />
          )}
        </span>
      )}
      {columns === "list" && (
        <span role="gridcell" className="song-dim song-album">
          <AlbumLink song={song} />
        </span>
      )}
      {columns === "list" && (
        <span role="gridcell" className="song-dim song-added">
          {song.addedAt ? date(song.addedAt) : ""}
        </span>
      )}
      <span role="gridcell" className="song-like" data-liked={liked || undefined}>
        <Like song={song} size={16} small tab={-1} />
      </span>
      <span role="gridcell" className="song-time">
        {song.seconds ? time(song.seconds) : ""}
      </span>
    </div>
  );
}

const NOBODY: ReadonlySet<string> = new Set();

export function SongList({
  songs,
  columns,
  label,
  scroller,
  sorting,
  onSort,
  from,
  extra = [],
  onRemove,
  onMove,
  onDrop,
}: {
  songs: Song[];
  columns: Columns;
  label: string;
  scroller: RefObject<HTMLElement | null>;
  sorting?: Sorting;
  onSort?: (by: By) => void;
  from?: string;
  extra?: Extra[];
  onRemove?: (songs: Song[]) => void;
  onMove?: (from: number[], to: number) => void;
  onDrop?: (songs: Song[], at: number) => void;
}) {
  const me = useId();
  const roomy = useUi((s) => s.rows) === "roomy";
  const height = HEIGHT[roomy ? "roomy" : "dense"];
  const mark = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pointed = useRef(-1);
  const [top, setTop] = useState(0);
  const [here, setHere] = useState(0);
  const picked = useSelected((s) => (s.list === me ? s.keys : NOBODY));
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const liked = usePlayer((s) => s.liked);
  const s = scroller.current;
  useLayoutEffect(() => {
    if (!box.current || !s) return;
    const measure = () => {
      if (box.current)
        setTop(
          box.current.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop,
        );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(s);
    if (box.current.parentElement) watch.observe(box.current.parentElement);
    return () => watch.disconnect();
  }, [s]);
  const rows = useVirtualizer({
    count: songs.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => height,
    overscan: 10,
    scrollMargin: top,
    scrollPaddingEnd: 110,
    scrollPaddingStart: 70,
  });
  useLayoutEffect(() => rows.measure(), [height]);
  const guests = columns !== "album" || songs.some((s) => s.artists.length > 1);
  const play = (at: number) => usePlayer.getState().play(songs, at);
  const own: Extra[] = onRemove
    ? [
        ...extra,
        { icon: <XIcon size={17} weight="light" />, text: "Remove from here", run: onRemove },
      ]
    : extra;
  const put = (next: { keys: ReadonlySet<string>; anchor: number }) =>
    setSelected(me, songs, next, own);
  const press = (at: number, add = false, range = false) => {
    const now = useSelected.getState();
    const mine = now.list === me ? now : { keys: NOBODY, anchor: here };
    put(pick(mine, songs, { at, add, range }));
  };
  const show = (at: number) => {
    const to = Math.min(songs.length - 1, Math.max(0, at));
    setHere(to);
    rows.scrollToIndex(to);
    requestAnimationFrame(() =>
      box.current?.querySelector<HTMLElement>(`[data-at="${to}"]`)?.focus({ preventScroll: true }),
    );
    return to;
  };
  const chosen = () => songs.filter((s) => picked.has(keyOf(s)));
  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).role !== "row") return;
    const to = {
      ArrowDown: here + 1,
      ArrowUp: here - 1,
      PageDown: here + 12,
      PageUp: here - 12,
      Home: 0,
      End: songs.length - 1,
    }[e.key];
    if (e.altKey && onMove && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      const down = e.key === "ArrowDown";
      if (down ? here < songs.length - 1 : here > 0) {
        onMove([here], down ? here + 2 : here - 1);
        requestAnimationFrame(() => show(here + (down ? 1 : -1)));
      }
      e.stopPropagation();
    } else if (to !== undefined) press(show(to), false, e.shiftKey);
    else if (e.key === "Enter") play(here);
    else if (e.key === "Delete" && onRemove) onRemove(picked.size ? chosen() : [songs[here]]);
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    const now = useSelected.getState();
    if (now.list !== me) return;
    const left = songs.filter((s) => now.keys.has(keyOf(s)));
    if (left.length === now.keys.size) return;
    if (!left.length) selectNone();
    else useSelected.setState({ songs: left, keys: new Set(left.map(keyOf)) });
  }, [songs, me]);
  useEffect(() => () => void (useSelected.getState().list === me && selectNone()), [me]);
  useEffect(() => {
    if (columns !== "list" && columns !== "album") return;
    onPage.all = () => put({ keys: new Set(songs.map(keyOf)), anchor: 0 });
    onPage.find = (id) => {
      const at = songs.findIndex((s) => s.id === id);
      if (at < 0) return false;
      rows.scrollToIndex(at, { align: "center" });
      setHere(at);
      put({ keys: new Set([keyOf(songs[at])]), anchor: at });
      return true;
    };
    return () => {
      onPage.all = onPage.find = undefined;
    };
  });

  const over = (y: number | null) => {
    const bar = line.current;
    if (!bar) return null;
    if (y === null || !box.current) {
      delete bar.dataset.on;
      return null;
    }
    const at = Math.min(
      songs.length,
      Math.max(0, Math.round((y - box.current.getBoundingClientRect().top) / height)),
    );
    bar.style.transform = `translateY(${at * height - 1}px)`;
    bar.dataset.on = "";
    return at;
  };
  const take = useTake(
    `rows ${me}`,
    onMove || onDrop
      ? {
          say: (load: Load) => {
            if (from && load.from === from) return onMove ? "Move it here" : null;
            return onDrop ? `Add to ${label}` : null;
          },
          drop: (fallen, load, at) => {
            if (from && load.from === from && load.places)
              onMove?.(load.places, at ?? songs.length);
            else onDrop?.(fallen, at ?? songs.length);
          },
          over,
        }
      : null,
  );
  const rowOf = (target: EventTarget) =>
    (target as HTMLElement).closest<HTMLElement>("[data-at]")?.dataset.at;

  return (
    <div
      className="songs"
      data-columns={columns}
      data-roomy={roomy || undefined}
      data-guests={guests || undefined}
      role="grid"
      aria-label={label}
      aria-rowcount={songs.length}
      aria-multiselectable="true"
      {...take}
    >
      {(columns === "album" || columns === "list") && (
        <div className="songs-head" role="row">
          <span role="columnheader" className="song-n">
            #
          </span>
          <Head by="title" sorting={sorting} onSort={onSort}>
            Title
          </Head>
          {guests && !roomy && (
            <span role="columnheader">{columns === "album" ? "With" : "Artist"}</span>
          )}
          {columns === "list" && (
            <Head by="album" className="song-album" sorting={sorting} onSort={onSort}>
              Album
            </Head>
          )}
          {columns === "list" && (
            <Head by="added" className="song-added" sorting={sorting} onSort={onSort}>
              Added
            </Head>
          )}
          <span role="columnheader" aria-label="Liked" />
          <Head by="time" className="song-time" sorting={sorting} onSort={onSort}>
            Time
          </Head>
        </div>
      )}
      <RightClick
        items={() => {
          const at = pointed.current;
          if (!songs[at]) return [];
          const { list, keys } = useSelected.getState();
          const mine = list === me && keys.has(keyOf(songs[at]));
          const all = mine ? songs.filter((s) => keys.has(keyOf(s))) : [songs[at]];
          const start = () =>
            all.length > 1 ? usePlayer.getState().play(all, 0, false) : play(at);
          return [
            ...songMenu(all, start),
            ...(own.length ? (["gap"] as MenuEntry[]) : []),
            ...own.map((x) => ({ icon: x.icon, text: x.text, run: () => x.run(all) })),
          ];
        }}
      >
        <div
          ref={box}
          onPointerOver={(e) => {
            const row = (e.target as HTMLElement).closest<HTMLElement>("[data-at]");
            if (!row || !mark.current) return;
            const at = Number(row.dataset.at) * height;
            if (!mark.current.dataset.on) mark.current.style.transition = "none";
            mark.current.style.transform = `translateY(${at}px)`;
            if (!mark.current.dataset.on) {
              mark.current.getBoundingClientRect();
              mark.current.style.transition = "";
              mark.current.dataset.on = "1";
            }
          }}
          onPointerLeave={() => delete mark.current?.dataset.on}
          onContextMenuCapture={(e) => {
            const at = rowOf(e.target);
            pointed.current = at === undefined ? -1 : Number(at);
            if (at === undefined) return;
            setHere(Number(at));
            if (!picked.has(keyOf(songs[Number(at)]))) press(Number(at));
          }}
          className="relative"
          style={{ height: rows.getTotalSize() }}
          onKeyDown={keys}
          onPointerDown={(e) => {
            const found = rowOf(e.target);
            if (found === undefined || e.button !== 0) return;
            if ((e.target as HTMLElement).closest("button, a")) return;
            const at = Number(found);
            const already = picked.has(keyOf(songs[at]));
            const plain = !(e.ctrlKey || e.metaKey || e.shiftKey);
            setHere(at);
            if (!plain || !already) press(at, e.ctrlKey || e.metaKey, e.shiftKey);
            else if (picked.size > 1) {
              const settle = () => {
                if (!document.documentElement.hasAttribute("data-dragging")) press(at);
              };
              window.addEventListener("pointerup", settle, { once: true, capture: true });
            }
            if (!plain) return;
            grab(e, () => {
              const now = useSelected.getState();
              const mine = now.list === me && now.keys.has(keyOf(songs[at]));
              const all = mine ? songs.filter((s) => now.keys.has(keyOf(s))) : [songs[at]];
              return {
                songs: all,
                title: all.length === 1 ? all[0].title : count(all.length, "song"),
                covers: all.slice(0, 3).map((s) => s.album.cover),
                from,
                places: all.map((s) => songs.indexOf(s)),
              };
            });
          }}
        >
          <span ref={mark} className="songs-mark" style={{ height }} />
          <span ref={line} className="songs-line" />
          {rows.getVirtualItems().map((item) => {
            const s = songs[item.index];
            const key = keyOf(s);
            return (
              <div
                key={item.key}
                className="absolute inset-x-0 top-0"
                style={{ height, transform: `translateY(${item.start - top}px)` }}
              >
                <Row
                  song={s}
                  at={item.index}
                  columns={columns}
                  guests={guests}
                  now={song?.id === s.id}
                  playing={playing}
                  liked={liked.has(s.id)}
                  selected={picked.has(key)}
                  here={here === item.index}
                  roomy={roomy}
                  onPlay={() => play(item.index)}
                />
              </div>
            );
          })}
        </div>
      </RightClick>
    </div>
  );
}
