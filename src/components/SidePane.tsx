import {
  CaretRightIcon,
  DotsSixVerticalIcon,
  PlaylistIcon,
  ShuffleIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Reorder } from "motion/react";
import { useRef, useState } from "react";
import { Blocks, ExtIcon } from "@/ext/Blocks";
import { useExtensions } from "@/ext/host";
import { useTake } from "@/lib/drag";
import { count, length, time } from "@/lib/format";
import { WIDE } from "@/lib/layout";
import { useLyrics, versesOf } from "@/lib/lyrics";
import { names } from "@/lib/names";
import { go, useRoute } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { spread } from "@/lib/queue";
import { say } from "@/lib/shelf";
import type { Song } from "@/lib/types";
import { type SideTab, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { useWeb } from "@/lib/web";
import { Artists } from "./Artists";
import { arranged, useLayout } from "./arranged";
import { Cover } from "./Cover";
import { Like } from "./Like";
import { Flow, useNow } from "./lyrics/Flow";
import { CoverSwap } from "./Sleeve";
import { addAll, askNew, songMenu } from "./songMenu";
import { IconButton, MenuButton, menuAt, Tabs } from "./ui";
import { WebSlot } from "./WebStage";

function UpNext({ song, at, past }: { song: Song; at: number; past?: boolean }) {
  return (
    <button
      type="button"
      className="next"
      title={`${song.title}, ${names(song.artists)}`}
      onDoubleClick={() => usePlayer.getState().jump(at)}
      onContextMenu={menuAt(() => [
        ...songMenu([song], () => usePlayer.getState().jump(at)),
        ...(past
          ? []
          : [
              "gap" as const,
              {
                icon: <XIcon size={17} weight="light" />,
                text: "Remove from the queue",
                run: () => leave(at, song),
              },
            ]),
      ])}
    >
      <Cover src={song.album.cover} size={36} />
      <span className="next-t">
        <b>{song.title}</b>
        <small>{names(song.artists)}</small>
      </span>
      <span className="song-time">{time(song.seconds)}</span>
    </button>
  );
}

function leave(at: number, song: Song) {
  const { queue, remove } = usePlayer.getState();
  remove(at);
  done(`${song.title} does not come any more`, song.title, () =>
    usePlayer.setState((s) => {
      const to = Math.max(s.queue.at + 1, at - (queue.at - s.queue.at));
      return { queue: { ...s.queue, songs: s.queue.songs.toSpliced(to, 0, song) } };
    }),
  );
}

function Now({ song }: { song: Song }) {
  const queue = usePlayer((s) => s.queue);
  const home = useRoute().at === "home";
  const onWeb = useWeb((s) => !!s.id);
  const loaded = useLyrics(song);
  const verses = versesOf(loaded.is === "ready" ? loaded.data : null, song);
  const now = useNow(verses, song.id);
  const verse = verses[now]?.gap || now < 0 ? verses[now + 1] : verses[now];
  const after = verses.slice(verses.indexOf(verse) + 1).find((v) => !v.gap);
  const coming = queue.songs.slice(queue.at + 1, queue.at + 9);
  return (
    <div className="side-now" data-home={home || undefined} data-web={onWeb || undefined}>
      <WebSlot />
      <button
        type="button"
        onContextMenu={menuAt(() => songMenu([song], () => usePlayer.getState().toggle()))}
        className="tray side-cover"
        data-tilts=""
        aria-label={`Open ${song.album.title}`}
        onClick={() => go({ at: "album", id: song.album.id })}
      >
        <CoverSwap src={song.album.cover} tilt={6} shown={300} />
      </button>
      <div className="side-song">
        <div className="min-w-0">
          <h2 title={song.title}>{song.title}</h2>
          <p>
            <Artists of={song.artists} />
          </p>
        </div>
        <Like song={song} size={20} />
      </div>
      {verse && (
        <button
          type="button"
          className="side-line"
          aria-label="Open the lyrics"
          onClick={() => useUi.getState().set({ stage: true })}
        >
          <span dir="auto" data-waiting={verse !== verses[now] || undefined}>
            {verse.text}
          </span>
          <small dir="auto">{after?.text}</small>
        </button>
      )}
      {coming.length > 0 && (
        <div className="side-next">
          <h3>Up next</h3>
          {coming.map((s, i) => (
            <UpNext key={stableKey(s)} song={s} at={queue.at + 1 + i} />
          ))}
        </div>
      )}
    </div>
  );
}

const keyOf = new WeakMap<Song, string>();
let made = 0;
function stableKey(song: Song) {
  const known = keyOf.get(song);
  if (known) return known;
  const key = `q${++made}`;
  keyOf.set(song, key);
  return key;
}

export function QueueList() {
  const queue = usePlayer((s) => s.queue);
  const fixed = usePlayer((s) => s.live && !s.ours);
  const { reorder, jump } = usePlayer.getState();
  const box = useRef<HTMLDivElement>(null);
  const coming = queue.songs.slice(queue.at + 1, queue.at + 61);
  const later = queue.songs.slice(queue.at + 61);
  const left = queue.songs.slice(queue.at + 1);
  const from = Math.max(0, queue.at - 30);
  const past = queue.songs.slice(from, queue.at);
  const [open, setOpen] = useState(false);
  const line = useRef<HTMLSpanElement>(null);
  const falls = useTake("queue", {
    say: () => "Add to the queue",
    drop: (songs, _, at) => {
      const before = usePlayer.getState().queue;
      if (fixed) return addAll(songs, false);
      const to = before.at + 1 + Math.min(at ?? coming.length, coming.length);
      usePlayer.setState({ queue: { ...before, songs: before.songs.toSpliced(to, 0, ...songs) } });
      done(`Added ${say(songs)} to the queue`, say(songs), () =>
        usePlayer.setState((s) => ({ queue: { ...before, at: s.queue.at } })),
      );
    },
    over: (y) => {
      const bar = line.current;
      const rows = [...(box.current?.querySelectorAll<HTMLElement>(".queue-i") ?? [])];
      if (!bar || y === null || !rows.length || !box.current) {
        delete bar?.dataset.on;
        return null;
      }
      const at = rows.filter((r) => {
        const b = r.getBoundingClientRect();
        return y > b.top + b.height / 2;
      }).length;
      const edge =
        rows[at]?.getBoundingClientRect().top ?? rows.at(-1)!.getBoundingClientRect().bottom;
      bar.style.transform = `translateY(${edge - box.current.getBoundingClientRect().top - 1}px)`;
      bar.dataset.on = "";
      return at;
    },
  });
  const put = (songs: Song[]) =>
    usePlayer.setState((s) => ({
      queue: { ...s.queue, songs: [...s.queue.songs.slice(0, s.queue.at + 1), ...songs] },
    }));
  if (left.length === 0)
    return (
      <p className="side-empty queue-none" {...falls}>
        Nothing comes after this song. Drag songs in here, or right-click one and choose “Add to
        queue”.
      </p>
    );
  return (
    <div className="queue" ref={box} {...falls}>
      <span ref={line} className="songs-line" />
      <div className="queue-sum queue-head">
        <span>
          {count(left.length, "song")}, {length(left.reduce((n, s) => n + s.seconds, 0))}
        </span>
        <IconButton
          size="sm"
          label="Mix what is left"
          disabled={fixed || left.length < 2}
          onClick={() => {
            put(spread(left));
            done("Mixed what is left", "the order of the queue", () => put(left));
          }}
        >
          <ShuffleIcon size={16} weight="light" />
        </IconButton>
        <IconButton size="sm" label="Keep as a playlist" onClick={() => askNew(queue.songs)}>
          <PlaylistIcon size={17} weight="light" />
        </IconButton>
        <IconButton
          size="sm"
          label="Clear the queue"
          disabled={fixed}
          onClick={() => {
            put([]);
            done("The queue is empty", "the queue", () => put(left));
          }}
        >
          <TrashIcon size={16} weight="light" />
        </IconButton>
      </div>
      {past.length > 0 && (
        <button
          type="button"
          className="queue-past"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <CaretRightIcon size={12} />
          Played before, {count(past.length, "song")}
        </button>
      )}
      {open && (
        <div className="queue-was">
          {past.map((song, i) => (
            <UpNext key={stableKey(song)} song={song} at={from + i} past />
          ))}
        </div>
      )}
      <Reorder.Group axis="y" values={coming} onReorder={(order) => reorder([...order, ...later])}>
        {coming.map((song, i) => (
          <Reorder.Item
            key={stableKey(song)}
            value={song}
            drag={fixed ? false : "y"}
            className="queue-i"
            dragConstraints={box}
            dragElastic={0.08}
            transition={{ type: "spring", duration: 0.32, bounce: 0.1 }}
          >
            {!fixed && <DotsSixVerticalIcon size={16} className="queue-grip" />}
            <UpNext song={song} at={queue.at + 1 + i} />
            {!fixed && (
              <button
                type="button"
                className="queue-x"
                aria-label={`Remove ${song.title}`}
                onClick={() => leave(queue.at + 1 + i, song)}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <XIcon size={13} />
              </button>
            )}
          </Reorder.Item>
        ))}
      </Reorder.Group>
      {later.length > 0 && <p className="queue-sum">and {count(later.length, "more song")}</p>}
      <button type="button" className="sr-only" onClick={() => jump(queue.at + 1)}>
        Play the next song now
      </button>
    </div>
  );
}

export function Lyrics({ song }: { song: Song }) {
  const loaded = useLyrics(song);
  if (loaded.is === "loading") return <LyricBones />;
  if (loaded.is === "failed")
    return <p className="side-empty">The lyrics could not be loaded. Check your connection.</p>;
  const lyrics = loaded.data;
  if (!lyrics)
    return <p className="side-empty">Neither LRCLIB nor Spotify has lyrics for this song.</p>;
  if (lyrics.instrumental) return <p className="side-empty">This one has no words.</p>;
  if (lyrics.timing === "none")
    return (
      <div className="untimed">
        {lyrics.lines.map((line, i) => (
          <p key={i} dir="auto">
            {line.text || "\u00a0"}
          </p>
        ))}
      </div>
    );
  return <Flow verses={versesOf(lyrics, song)} song={song.id} place={0.3} />;
}

function LyricBones() {
  return (
    <div className="lyrics">
      {[82, 64, 90, 71, 58].map((w) => (
        <span key={w} className="bone h-5" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

function Panels({ tab }: { tab: SideTab }) {
  const running = useExtensions((s) => s.running);
  const panels = Object.entries(running).flatMap(([id, r]) =>
    r.panels.map((p) => ({ ...p, at: `panel ${id} ${p.id}` as const })),
  );
  if (!panels.length) return null;
  const now = panels.find((p) => p.at === tab);
  return (
    <MenuButton
      items={() =>
        panels.map((p) => ({
          icon: <ExtIcon name={p.icon} />,
          text: p.title,
          run: () => useUi.getState().set({ side: p.at }),
        }))
      }
    >
      <button
        type="button"
        className="ibtn"
        data-size="sm"
        data-on={now ? "" : undefined}
        aria-label={now ? `${now.title}, other panels` : "Panels of extensions"}
      >
        <ExtIcon name={now?.icon ?? ""} size={17} />
      </button>
    </MenuButton>
  );
}

function Panel({ tab }: { tab: string }) {
  const [, id, place] = tab.split(" ");
  const panel = useExtensions((s) => s.running[id]?.panels.find((p) => p.id === place));
  if (!panel) return <p className="side-empty">This panel belongs to an extension that is off.</p>;
  return (
    <div className="xb side-panel" key={panel.id}>
      <Blocks id={id} blocks={panel.blocks} />
    </div>
  );
}

function Grip() {
  const left = useLayout().side === "left";
  return (
    <i
      className="side-grip"
      onDoubleClick={() => arranged.wide(null)}
      onPointerDown={(e) => {
        const pane = e.currentTarget.parentElement?.getBoundingClientRect();
        if (e.button !== 0 || !pane) return;
        e.preventDefault();
        const grip = e.currentTarget;
        const from = e.clientX;
        grip.setPointerCapture(e.pointerId);
        grip.dataset.held = "";
        const most = Math.min(WIDE.max, innerWidth * 0.45);
        grip.onpointermove = (m) => {
          const more = left ? m.clientX - from : from - m.clientX;
          if (Math.abs(more) < 3 && !grip.dataset.moved) return;
          grip.dataset.moved = "";
          arranged.wide(Math.round(Math.min(most, Math.max(WIDE.min, pane.width + more))));
        };
        grip.onlostpointercapture = () => {
          grip.onpointermove = null;
          delete grip.dataset.held;
          delete grip.dataset.moved;
        };
      }}
    />
  );
}

export function SidePane() {
  const tab = useUi((s) => s.side);
  const song = useCurrent();
  if (!tab) return null;
  return (
    <aside className="side glass" aria-label="Now playing">
      <Grip />
      <div className="side-head">
        <Tabs
          label="Now playing"
          value={tab}
          options={[
            ["now", "Song"],
            ["queue", "Queue"],
            ["lyrics", "Lyrics"],
          ]}
          onChange={(side) => useUi.getState().set({ side })}
        />
        <Panels tab={tab} />
        <IconButton size="sm" label="Close" onClick={() => useUi.getState().set({ side: null })}>
          <XIcon size={16} />
        </IconButton>
      </div>
      <div className="side-body" data-tab={tab}>
        {tab.startsWith("panel ") && <Panel tab={tab} />}
        {!song && !tab.startsWith("panel ") && (
          <p className="side-empty">Play a song and it shows up here.</p>
        )}
        {song && tab === "now" && <Now song={song} />}
        {song && tab === "queue" && <QueueList />}
        {song && tab === "lyrics" && <Lyrics key={song.id} song={song} />}
      </div>
    </aside>
  );
}
