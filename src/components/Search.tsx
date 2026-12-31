import {
  ArrowCounterClockwiseIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ChartDonutIcon,
  CheckIcon,
  ChecksIcon,
  CrosshairSimpleIcon,
  FastForwardIcon,
  GameControllerIcon,
  GearSixIcon,
  HeartIcon,
  type Icon,
  LayoutIcon,
  LinkSimpleIcon,
  MagnifyingGlassIcon,
  MicrophoneStageIcon,
  PaintBrushIcon,
  PauseIcon,
  PictureInPictureIcon,
  PlayIcon,
  PlusIcon,
  PuzzlePieceIcon,
  QuestionIcon,
  QueueIcon,
  RepeatIcon,
  RewindIcon,
  ShuffleIcon,
  SidebarSimpleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SlidersHorizontalIcon,
  SpeakerHighIcon,
  SpeakerLowIcon,
  SpeakerXIcon,
  TextTIcon,
  TrayArrowDownIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ExtIcon } from "@/ext/Blocks";
import { call, useExtensions } from "@/ext/host";
import { ACTIONS, keysNow } from "@/lib/actions";
import { isLink, openLink } from "@/lib/bring";
import { catalog } from "@/lib/catalog";
import { wantWeb } from "@/lib/consent";
import { flag } from "@/lib/flags";
import { count, time } from "@/lib/format";
import { useLoad } from "@/lib/hooks";
import { findSongs, type WebPlace, webPlaces } from "@/lib/match";
import { names } from "@/lib/names";
import { go } from "@/lib/nav";
import { sift } from "@/lib/order";
import { songsOf, useOwn } from "@/lib/own";
import { usePlayer } from "@/lib/player";
import { putInto, songsIn } from "@/lib/shelf";
import type { Found, Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { inApp } from "@/lib/window";
import { Cover } from "./Cover";
import { albumMenu, artistMenu, cardMenu } from "./cardMenu";
import { type Some, songMenu, targets, withSome } from "./songMenu";
import { type MenuEntry, menuAt } from "./ui";

interface Hit {
  key: string;
  group: string;
  title: string;
  sub: string;
  side?: string;
  cover?: string | null;
  icon?: ReactNode;
  round?: boolean;
  verb: string;
  run: () => void;
  songs?: Some;
  menu?: () => MenuEntry[];
}

const NOTHING: Found = { songs: [], albums: [], artists: [], playlists: [] };

const ICONS: Record<string, Icon> = {
  next: SkipForwardIcon,
  previous: SkipBackIcon,
  ahead: FastForwardIcon,
  behind: RewindIcon,
  louder: SpeakerHighIcon,
  quieter: SpeakerLowIcon,
  mute: SpeakerXIcon,
  like: HeartIcon,
  shuffle: ShuffleIcon,
  repeat: RepeatIcon,
  loop: RepeatIcon,
  lyrics: MicrophoneStageIcon,
  mini: PictureInPictureIcon,
  equalizer: SlidersHorizontalIcon,
  queue: QueueIcon,
  side: SidebarSimpleIcon,
  words: TextTIcon,
  overlay: GameControllerIcon,
  hub: TrayArrowDownIcon,
  arrange: LayoutIcon,
  maker: PaintBrushIcon,
  playing: CrosshairSimpleIcon,
  all: ChecksIcon,
  new: PlusIcon,
  undo: ArrowCounterClockwiseIcon,
  back: CaretLeftIcon,
  forward: CaretRightIcon,
  listening: ChartDonutIcon,
  extensions: PuzzlePieceIcon,
  settings: GearSixIcon,
  help: QuestionIcon,
};

function commands(): Hit[] {
  const { playing } = usePlayer.getState();
  const make = (title: string, icon: ReactNode, run: () => void, side?: string): Hit => ({
    key: title,
    group: "Do something",
    title,
    sub: "",
    side,
    icon,
    verb: "Run",
    run,
  });
  return [
    ...ACTIONS.filter((a) => a.id !== "search" && a.id !== "find").map((a) => {
      const Shape = ICONS[a.id] ?? (playing ? PauseIcon : PlayIcon);
      return make(a.name, <Shape size={18} weight="light" />, a.run, keysNow(a.id) || undefined);
    }),
    make("Open liked songs", <HeartIcon size={18} weight="light" />, () => go({ at: "liked" })),
    ...Object.entries(useExtensions.getState().running).flatMap(([id, r]) =>
      r.commands.map((c) =>
        make(c.title, <ExtIcon name={c.icon} size={18} />, () => call(id, c.call)),
      ),
    ),
  ];
}

function hits(found: Found): Hit[] {
  return [
    ...found.songs.slice(0, 6).map(
      (s): Hit => ({
        key: `s${s.id}`,
        group: "Songs",
        title: s.title,
        sub: names(s.artists),
        side: time(s.seconds),
        cover: s.album.cover,
        verb: "Play",
        run: () => usePlayer.getState().play([s, ...found.songs.filter((x) => x !== s)], 0, false),
        songs: [s],
      }),
    ),
    ...found.artists.slice(0, 3).map(
      (a): Hit => ({
        key: `a${a.id}`,
        group: "Artists",
        title: a.name,
        sub: a.count ? count(a.count, "liked song") : "Artist",
        cover: a.picture,
        round: true,
        verb: "Open",
        run: () => go({ at: "artist", id: a.id }),
        songs: () => catalog.artist(a.id).then((x) => x.popular),
        menu: () => artistMenu(a),
      }),
    ),
    ...found.albums.slice(0, 4).map(
      (a): Hit => ({
        key: `r${a.id}`,
        group: "Albums",
        title: a.title,
        sub: names(a.artists),
        side: String(a.year),
        cover: a.cover,
        verb: "Open",
        run: () => go({ at: "album", id: a.id }),
        songs: () => catalog.album(a.id).then((x) => x.songs),
        menu: () => albumMenu(a),
      }),
    ),
    ...found.playlists.slice(0, 3).map(
      (p): Hit => ({
        key: `p${p.id}`,
        group: "Playlists",
        title: p.title,
        sub: count(p.count, "song"),
        cover: p.cover,
        verb: "Open",
        run: () => go({ at: "playlist", id: p.id }),
        songs: () => songsIn(p.id),
        menu: () =>
          cardMenu(
            () => songsIn(p.id),
            () => go({ at: "playlist", id: p.id }),
          ),
      }),
    ),
  ];
}

const linkHit = (link: string): Hit => ({
  key: "link",
  group: "A link",
  title: "Open this link",
  sub: "Songs, playlists and albums from Spotify, YouTube, SoundCloud, Apple Music and Deezer",
  icon: <LinkSimpleIcon size={18} weight="light" />,
  verb: "Open",
  run: () => void openLink(link),
});

const elsewhereHit: Hit = {
  key: "elsewhere",
  group: "Somewhere else",
  title: "Look on YouTube Music and SoundCloud too",
  sub: "",
  icon: <MagnifyingGlassIcon size={18} weight="light" />,
  verb: "Look",
  run: () => {
    const asked = document.querySelector<HTMLInputElement>(".search input")?.value ?? "";
    wantWeb(() => useUi.setState({ search: true, asked }));
  },
};

const GROUP: Record<WebPlace, string> = { youtube: "YouTube Music", soundcloud: "SoundCloud" };
const found = new Map<string, Song[]>();
function useElsewhere(text: string): Hit[] {
  const web = useUi((s) => s.web);
  const places = useUi((s) => s.places);
  const [, redraw] = useState(0);
  const asks = web === true && inApp && text.length > 1 && !isLink(text);
  useEffect(() => {
    if (!asks) return;
    const timer = setTimeout(() => {
      for (const place of webPlaces()) {
        const key = `${place} ${text}`;
        if (found.has(key)) continue;
        findSongs(place, text).then(
          (songs) => {
            if (found.size > 60) found.clear();
            found.set(key, songs);
            redraw((n) => n + 1);
          },
          () => {},
        );
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [asks, text]);
  const known = places.map((p) => found.get(`${p} ${text}`)?.length ?? -1).join();
  return useMemo(() => {
    if (!asks) return [];
    return webPlaces().flatMap((place) => {
      const songs = found.get(`${place} ${text}`) ?? [];
      return songs.slice(0, 6).map(
        (s, i): Hit => ({
          key: `w${s.id}`,
          group: GROUP[place],
          title: s.title,
          sub: names(s.artists),
          side: time(s.seconds),
          cover: s.album.cover,
          verb: "Play",
          run: () => usePlayer.getState().play(songs, i, false),
          songs: [s],
        }),
      );
    });
  }, [asks, text, known]);
}

function ownHits(word: string): Hit[] {
  const { songs, lists } = useOwn.getState();
  const found = sift(songs, word);
  return [
    ...found.slice(0, 4).map(
      (s): Hit => ({
        key: `f${s.id}`,
        group: "My files",
        title: s.title,
        sub: names(s.artists),
        side: time(s.seconds),
        cover: s.album.cover,
        verb: "Play",
        run: () => usePlayer.getState().play([s, ...found.filter((x) => x !== s)], 0, false),
        songs: [s],
      }),
    ),
    ...lists
      .filter((l) => l.title.toLowerCase().includes(word))
      .slice(0, 3)
      .map(
        (l): Hit => ({
          key: `l${l.id}`,
          group: "My playlists",
          title: l.title,
          sub: count(l.songs.length, "song"),
          cover: songsOf(l, songs)[0]?.album.cover ?? null,
          verb: "Open",
          run: () => go({ at: "own", id: l.id }),
          songs: () => songsIn(l.id),
          menu: () =>
            cardMenu(
              () => songsIn(l.id),
              () => go({ at: "own", id: l.id }),
            ),
        }),
      ),
  ];
}

export function Search() {
  const [text, setText] = useState(useUi.getState().asked || (flag("search") ?? ""));
  useEffect(() => {
    useUi.setState({ asked: "" });
  }, []);
  const running = useExtensions((s) => s.running);
  const wanted = useDeferredValue(text.trim());
  const loaded = useLoad(`search ${wanted}`, () =>
    wanted ? catalog.search(wanted) : Promise.resolve(NOTHING),
  );
  const elsewhere = useElsewhere(wanted);
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);
  const close = () => useUi.getState().set({ search: false, into: null });
  const into = useUi((s) => s.into);
  const target = useOwn((s) => s.lists.find((l) => l.id === into));
  const there = useMemo(() => new Set(target?.songs.map((s) => s.id)), [target]);
  const isIn = (hit: Hit) => Array.isArray(hit.songs) && hit.songs.every((s) => there.has(s.id));

  const all = useMemo(() => {
    const word = wanted.toLowerCase();
    const cmds = commands().filter((c) => !word || c.title.toLowerCase().includes(word));
    const found = [...(loaded.is === "ready" ? hits(loaded.data) : []), ...elsewhere];
    if (isLink(wanted)) return [linkHit(wanted)];
    if (into) return word ? [...ownHits(word), ...found].filter((h) => h.key !== `l${into}`) : [];
    const more = inApp && word.length > 1 && !useUi.getState().web ? [elsewhereHit] : [];
    return word ? [...ownHits(word), ...found, ...more, ...cmds] : cmds;
  }, [loaded, wanted, running, into, elsewhere]);
  const pick = all[Math.min(at, all.length - 1)];

  useEffect(() => {
    back.current = document.activeElement;
    return () => (back.current as HTMLElement | null)?.focus?.();
  }, []);

  const step = (by: number) => {
    const to = (Math.min(at, all.length - 1) + by + all.length) % all.length;
    setAt(to);
    requestAnimationFrame(() =>
      list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }),
    );
  };
  const run = (hit: Hit | undefined) => {
    if (!hit) return;
    if (into) {
      if (hit.songs && !isIn(hit)) withSome(hit.songs, (songs) => void putInto(into, songs));
      return;
    }
    close();
    hit.run();
  };

  return (
    <div
      className="search-room"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        else if (e.key === "ArrowDown") step(1);
        else if (e.key === "ArrowUp") step(-1);
        else if (e.key === "Enter") run(pick);
        else return;
        e.preventDefault();
      }}
    >
      <div
        className="search glass-live"
        role="dialog"
        aria-modal="true"
        aria-label={into ? "Add songs" : "Search"}
      >
        <label className="search-field">
          {into ? (
            <PlusIcon size={22} weight="light" />
          ) : (
            <MagnifyingGlassIcon size={22} weight="light" />
          )}
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="search-list"
            aria-activedescendant={pick ? `hit-${all.indexOf(pick)}` : undefined}
            aria-label="Search"
            placeholder={into ? `Search for songs to add` : "Song, artist, playlist or command"}
            spellCheck={false}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
          />
          <span className="kbd">Esc</span>
        </label>
        <div className="search-main">
          <div className="search-list" id="search-list" role="listbox" ref={list}>
            {all.map((hit, i) => (
              <div key={hit.key} role="presentation">
                {hit.group !== all[i - 1]?.group && <h3>{hit.group}</h3>}
                <div
                  id={`hit-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={hit === pick}
                  className="hit"
                  onMouseMove={() => i !== at && setAt(i)}
                  onClick={() => run(hit)}
                  onContextMenu={menuAt(() =>
                    hit.menu
                      ? hit.menu()
                      : Array.isArray(hit.songs)
                        ? songMenu(hit.songs, hit.run)
                        : [],
                  )}
                >
                  {hit.icon ? (
                    <span className="hit-icon">{hit.icon}</span>
                  ) : (
                    <Cover src={hit.cover ?? null} size={32} round={hit.round} person={hit.round} />
                  )}
                  <b>{hit.title}</b>
                  {hit.sub && <small>{hit.sub}</small>}
                  {hit.side &&
                    (hit.icon ? <span className="kbd">{hit.side}</span> : <em>{hit.side}</em>)}
                  {hit.songs && (
                    <button
                      type="button"
                      tabIndex={-1}
                      className="hit-add"
                      data-in={(into && isIn(hit)) || undefined}
                      aria-label={into ? `Add ${hit.title}` : `Add ${hit.title} to a playlist`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (into) run(hit);
                        else if (hit.songs) menuAt(() => targets(hit.songs as Some))(e);
                      }}
                    >
                      {into && isIn(hit) ? <CheckIcon size={15} /> : <PlusIcon size={15} />}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {into && !wanted && (
              <p className="search-none">
                Type a song, an artist or a whole album. Every hit goes to the end of the playlist,
                and this stays open until you press Esc.
              </p>
            )}
            {loaded.is === "loading" && wanted && <SearchBones />}
            {loaded.is === "failed" && (
              <p className="search-none">Search needs a connection. You are offline right now.</p>
            )}
            {loaded.is === "ready" && all.length === 0 && (
              <p className="search-none">
                Nothing found for “{wanted}”. Check the spelling or try the artist's name.
              </p>
            )}
          </div>
          {pick && !pick.icon && (
            <div className="search-pick">
              <Cover src={pick.cover ?? null} round={pick.round} person={pick.round} />
              <b>{pick.title}</b>
              <small>{pick.sub}</small>
              <span className="search-verb">
                <span className="kbd">Enter</span>{" "}
                {into ? (isIn(pick) ? "is in it" : "Add") : pick.verb}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SearchBones() {
  return [58, 44, 66, 38].map((w) => (
    <div key={w} className="hit">
      <span className="bone size-8" />
      <span className="bone h-3" style={{ width: `${w}%` }} />
    </div>
  ));
}
