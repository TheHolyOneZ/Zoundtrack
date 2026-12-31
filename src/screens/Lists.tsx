import {
  CopyIcon,
  DotsThreeIcon,
  ExportIcon,
  HeartIcon,
  IntersectIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlaylistIcon,
  PlusIcon,
  PushPinIcon,
  PushPinSlashIcon,
  QueueIcon,
  ShuffleIcon,
  SortAscendingIcon,
  TagIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import {
  type ReactNode,
  type RefObject,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Artists } from "@/components/Artists";
import { Cover } from "@/components/Cover";
import { CoverFour } from "@/components/CoverFour";
import { askDrop } from "@/components/cardMenu";
import { giveMenu } from "@/components/Hub";
import { PlayPause } from "@/components/PlayPause";
import { Sleeve } from "@/components/Sleeve";
import { type Columns, SongList } from "@/components/SongList";
import { addAll, likeAll, targets } from "@/components/songMenu";
import { Button, Field, IconButton, MenuButton, type MenuEntry } from "@/components/ui";
import { coversIn, isWall, Wall } from "@/components/Wall";
import { catalog } from "@/lib/catalog";
import { coverAt } from "@/lib/cover";
import { useTake } from "@/lib/drag";
import { land } from "@/lib/flight";
import { count, length } from "@/lib/format";
import { type Loaded, useLoad } from "@/lib/hooks";
import { giveList } from "@/lib/hub";
import { useLiked } from "@/lib/liked";
import { type By, keepSorting, pressed, type Sorting, sift, sorted, sortingOf } from "@/lib/order";
import { useOwn } from "@/lib/own";
import { useCurrent, usePlayer } from "@/lib/player";
import {
  copyHere,
  dropHere,
  isHere,
  keepOrder,
  move,
  putInto,
  rename as renameList,
  setPin,
  takeOut,
  withoutDoubles,
} from "@/lib/shelf";
import type { Album, Playlist, Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { Empty, Page, RowBones, Wait } from "./parts";

const sizeOf = (title: string) =>
  title.length <= 18 ? "l" : title.length <= 42 ? "m" : title.length <= 80 ? "s" : "xs";

export const total = (songs: Song[]) =>
  songs.length
    ? `${count(songs.length, "song")}, ${length(songs.reduce((n, s) => n + s.seconds, 0))}`
    : "empty";

function HeadLight({ cover }: { cover: string }) {
  return (
    <div className="head-light" aria-hidden="true">
      <img src={coverAt(cover, 60)} alt="" draggable={false} />
    </div>
  );
}

function PlayList({ songs, here, small }: { songs: Song[]; here: boolean; small?: boolean }) {
  const playing = usePlayer((s) => s.playing) && here;
  const { play, toggle } = usePlayer.getState();
  const press = () => (here ? toggle() : play(songs, 0, false));
  const word = playing ? "Pause" : here ? "Go on" : "Play";
  if (small)
    return (
      <button type="button" className="play-dot" data-slime="" aria-label={word} onClick={press}>
        <PlayPause playing={playing} size={16} />
      </button>
    );
  return (
    <Button kind="main" disabled={songs.length === 0} onClick={press}>
      <PlayPause playing={playing} size={15} />
      {word}
    </Button>
  );
}

function Sticky({
  shown,
  filter,
  onFilter,
}: {
  shown: Shown;
  filter: string;
  onFilter?: (text: string) => void;
}) {
  const mark = useRef<HTMLSpanElement>(null);
  const [past, setPast] = useState(false);
  const now = useCurrent();
  const here = !!now && shown.songs.some((s) => s.id === now.id);
  useEffect(() => {
    const el = mark.current;
    if (!el) return;
    const watch = new IntersectionObserver(([e]) =>
      setPast(!e.isIntersecting && e.boundingClientRect.top < 200),
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <span ref={mark} className="sticky-mark" />
      <div className="sticky glass-live" data-on={past || undefined} inert={!past}>
        <PlayList songs={shown.songs} here={here} small />
        <b>{shown.title}</b>
        <span className="sub-dim">{count(shown.songs.length, "song")}</span>
        {onFilter && (
          <span className="head-field">
            <Field
              label="Find in this list"
              icon={<MagnifyingGlassIcon size={16} />}
              placeholder="Find in this list"
              value={filter}
              onChange={onFilter}
            />
          </span>
        )}
      </div>
    </>
  );
}

function Header({
  cover,
  icon,
  title,
  sub,
  about,
  songs,
  more,
  record,
  wall,
  filter,
  onFilter,
  name,
  menu = [],
  rename,
  renameAbout,
}: {
  cover: string | null;
  icon?: ReactNode;
  title: string;
  sub: ReactNode;
  about?: string;
  songs: Song[];
  more?: ReactNode;
  record?: boolean;
  wall?: Song[];
  filter?: string;
  onFilter?: (text: string) => void;
  name?: ReactNode;
  menu?: MenuEntry[];
  rename?: () => void;
  renameAbout?: () => void;
}) {
  const playing = usePlayer((s) => s.playing);
  const now = useCurrent();
  const here = !!now && songs.some((s) => s.id === now.id);
  const { play } = usePlayer.getState();
  const tray = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => land(tray.current, cover), [cover]);
  const covers = useMemo(() => coversIn(wall ?? []), [wall]);
  const standing = isWall(covers);
  const light = cover ?? covers[0];
  return (
    <>
      {standing ? <Wall songs={wall ?? []} /> : light && <HeadLight cover={light} />}
      <header className="cover-head" data-record={record || undefined}>
        <div ref={tray} className="tray" data-tilts="">
          {record ? (
            <Sleeve cover={cover} playing={playing && here} />
          ) : (
            (icon ?? <Cover src={cover} tilt={7} />)
          )}
        </div>
        <div className="cover-head-t">
          {name || (
            <h1
              data-size={sizeOf(title)}
              title={rename ? `${title}\nDouble-click to rename` : title}
              data-edit={rename ? "" : undefined}
              onDoubleClick={rename}
            >
              {title}
            </h1>
          )}
          <p>{sub}</p>
          {about && (
            <p
              className="about"
              data-edit={renameAbout ? "" : undefined}
              title={renameAbout && "Double-click to change"}
              onDoubleClick={renameAbout}
            >
              {about}
            </p>
          )}
          <div className="cover-head-b">
            <PlayList songs={songs} here={here} />
            <Button
              disabled={songs.length === 0}
              onClick={() => play(songs, Math.floor(Math.random() * songs.length), true)}
            >
              <ShuffleIcon size={16} />
              Shuffle
            </Button>
            {more}
            <MenuButton
              items={() => [
                {
                  icon: <QueueIcon size={17} weight="light" />,
                  text: "Add all to queue",
                  off: songs.length === 0,
                  run: () => addAll(songs, false),
                },
                {
                  icon: <PlaylistIcon size={17} weight="light" />,
                  text: "Add all to playlist",
                  off: songs.length === 0,
                  more: () => targets(songs),
                },
                {
                  icon: <HeartIcon size={17} weight="light" />,
                  text: "Like all songs",
                  off:
                    songs.length === 0 || songs.every((s) => usePlayer.getState().liked.has(s.id)),
                  run: () => likeAll(songs),
                },
                {
                  icon: <TagIcon size={17} weight="light" />,
                  text: "Tags for all songs",
                  off: songs.length === 0,
                  run: () => useUi.getState().set({ keeping: { songs } }),
                },
                ...menu,
              ]}
            >
              <IconButton label="More" className="ibtn">
                <DotsThreeIcon size={22} weight="bold" />
              </IconButton>
            </MenuButton>
            {onFilter && (
              <span className="head-field">
                <Field
                  label="Find in this list"
                  icon={<MagnifyingGlassIcon size={16} />}
                  placeholder="Find in this list"
                  value={filter ?? ""}
                  onChange={onFilter}
                />
              </span>
            )}
          </div>
        </div>
      </header>
    </>
  );
}

function HeaderBones() {
  return (
    <>
      <div className="cover-head">
        <span className="bone size-[210px] rounded-2xl" />
        <div className="cover-head-t">
          <span className="bone h-11 w-80" />
          <span className="bone mt-3 h-4 w-52" />
          <span className="bone mt-6 h-9 w-44 rounded-full" />
        </div>
      </div>
      <RowBones />
    </>
  );
}

export interface Shown {
  title: string;
  cover: string | null;
  icon?: ReactNode;
  sub: ReactNode;
  about?: string;
  songs: Song[];
  none: string;
  more?: ReactNode;
  record?: boolean;
  wall?: Song[];
  below?: ReactNode;
  name?: ReactNode;
  menu?: MenuEntry[];
  rename?: () => void;
  renameAbout?: () => void;
  list?: string;
  remove?: (songs: Song[]) => void;
  add?: () => void;
}

function Songs({
  shown,
  columns,
  scroller,
  filter,
  words,
  onFilter,
  sorting,
  onSort,
}: {
  shown: Shown;
  columns: Columns;
  scroller: RefObject<HTMLElement | null>;
  filter: string;
  words: string;
  onFilter?: (text: string) => void;
  sorting: Sorting;
  onSort: (by: By | null) => void;
}) {
  const songs = useMemo(
    () => sorted(sift(shown.songs, words), sorting),
    [shown.songs, words, sorting],
  );
  const { list, add } = shown;
  const whole = !sorting && !words.trim();
  const falls = useTake(
    `empty ${list}`,
    list && !songs.length
      ? { say: () => `Add to ${shown.title}`, drop: (fallen) => void putInto(list, fallen) }
      : null,
  );
  return (
    <>
      <Header
        {...shown}
        songs={songs}
        filter={filter}
        onFilter={onFilter}
        menu={
          list && sorting && isHere(list)
            ? [
                "gap",
                {
                  icon: <SortAscendingIcon size={17} weight="light" />,
                  text: "Keep this order",
                  run: () => {
                    keepOrder(list, sorted(shown.songs, sorting));
                    onSort(null);
                  },
                },
                ...(shown.menu ?? []),
              ]
            : shown.menu
        }
      />
      <Sticky shown={{ ...shown, songs }} filter={filter} onFilter={onFilter} />
      {shown.below}
      {songs.length ? (
        <SongList
          label={shown.title}
          songs={songs}
          columns={columns}
          scroller={scroller}
          sorting={sorting}
          onSort={columns === "list" ? onSort : undefined}
          from={list}
          onRemove={list ? (gone) => void takeOut(list, gone) : shown.remove}
          onMove={list && whole ? (from, to) => move(list, shown.songs, from, to) : undefined}
          onDrop={
            list ? (fallen, at) => void putInto(list, fallen, whole ? at : undefined) : undefined
          }
        />
      ) : shown.songs.length ? (
        <Empty title={`Nothing with “${words.trim()}” in here`}>
          <Button onClick={() => onFilter?.("")}>Show all songs</Button>
        </Empty>
      ) : (
        <div className="fill" {...falls}>
          <Empty title="No songs in here yet">
            <p>{shown.none}</p>
            {add && (
              <Button kind="main" onClick={add}>
                <PlusIcon size={16} />
                Add songs
              </Button>
            )}
          </Empty>
        </div>
      )}
    </>
  );
}

export function ListPage<T>({
  label,
  loaded,
  show,
  columns,
  find = "",
  free,
  keep = label,
}: {
  label: string;
  loaded: Loaded<T>;
  show: (data: T) => Shown;
  columns: Columns;
  find?: string;
  free?: boolean;
  keep?: string;
}) {
  const [filter, setFilter] = useState(find);
  const [sorting, setSorting] = useState<Sorting>(() => sortingOf(keep));
  const words = useDeferredValue(filter);
  return (
    <Page label={label}>
      {(scroller) => (
        <>
          <Wait on={loaded} bones={<HeaderBones />} free={free}>
            {(data) => {
              const shown = show(data);
              return (
                <Songs
                  shown={shown}
                  columns={columns}
                  scroller={scroller}
                  filter={filter}
                  words={words}
                  onFilter={
                    columns === "list" && (filter || shown.songs.length > 8) ? setFilter : undefined
                  }
                  sorting={sorting}
                  onSort={(by) => {
                    const next = by && pressed(sorting, by);
                    setSorting(next);
                    keepSorting(keep, next);
                  }}
                />
              );
            }}
          </Wait>
        </>
      )}
    </Page>
  );
}

let justMade = "";
export const nameNext = (id: string) => {
  justMade = id;
};

export function useNaming(
  id: string,
  title: string,
  onName: (text: string, first: boolean) => void,
) {
  const [naming, setNaming] = useState(justMade === id);
  const first = useRef(naming);
  const field = useRef<HTMLInputElement>(null);
  const drop = useRef(false);
  const since = useRef(0);
  useEffect(() => {
    if (justMade === id) justMade = "";
    since.current = performance.now();
    if (naming) field.current?.select();
  }, [naming, id]);
  const node = naming && (
    <input
      ref={field}
      className="name-field"
      aria-label="Name of the playlist"
      defaultValue={title}
      maxLength={100}
      spellCheck={false}
      onBlur={(e) => {
        if (!drop.current && performance.now() - since.current < 400) {
          const { target } = e;
          setTimeout(() => target.select());
          return;
        }
        if (!drop.current && e.target.value.trim() !== title) onName(e.target.value, first.current);
        first.current = false;
        drop.current = false;
        setNaming(false);
      }}
      onKeyDown={(e) => {
        drop.current = e.key === "Escape";
        if (e.key !== "Enter" && e.key !== "Escape") return;
        since.current = 0;
        e.currentTarget.blur();
      }}
    />
  );
  return [node, () => setNaming(true)] as const;
}

const showAlbum = (a: Album): Shown => ({
  title: a.title,
  cover: a.cover,
  sub: (
    <>
      <Artists of={a.artists} />, {a.year}
      <span className="sub-dim">{total(a.songs)}</span>
    </>
  ),
  songs: a.songs,
  record: true,
  none: "Spotify lists this album without songs. It may not be available in your country.",
});

const showPlaylist = (p: Playlist): Shown => ({
  title: p.title,
  cover: p.cover,
  sub: (
    <>
      {p.owner === "You" ? "Your playlist at Spotify" : `by ${p.owner}`}
      <span className="sub-dim">{total(p.songs)}</span>
    </>
  ),
  about: p.about,
  songs: p.songs,
  none: p.edit
    ? "Drag songs in here, or look for some."
    : "Whoever made this playlist has not put anything in it yet.",
});

const showLiked = (songs: Song[]): Shown => ({
  title: "Liked songs",
  cover: songs[0]?.album.cover ?? null,
  icon: <CoverFour songs={songs} />,
  wall: songs,
  sub: total(songs),
  songs,
  none: "Press the heart next to a song and it lands here.",
});

export function AlbumPage({ id }: { id: string }) {
  const loaded = useLoad(`album ${id}`, () => catalog.album(id));
  return <ListPage label="Album" loaded={loaded} show={showAlbum} columns="album" />;
}

function useF2(rename: (() => void) | undefined) {
  const now = useRef(rename);
  now.current = rename;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== "F2" || !now.current) return;
      e.preventDefault();
      now.current();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}
export const addSongs = (id: string) => useUi.getState().set({ search: true, into: id });

export function useList(
  id: string,
  title: string,
  mine: boolean,
  about: { about?: string; cover?: string | null } = {},
) {
  const [name, rename] = useNaming(id, title, (text, first) => renameList(id, text, first));
  const pinned = useOwn((s) => s.pins.includes(id));
  useF2(mine ? rename : undefined);
  const here = isHere(id);
  const menu = (songs: Song[], more: MenuEntry[] = []): MenuEntry[] => [
    "gap",
    ...(mine
      ? [
          {
            icon: <PencilSimpleIcon size={17} weight="light" />,
            text: "Rename",
            side: "F2",
            run: rename,
          },
        ]
      : []),
    ...more,
    {
      icon: pinned ? (
        <PushPinSlashIcon size={17} weight="light" />
      ) : (
        <PushPinIcon size={17} weight="light" />
      ),
      text: pinned ? "Do not pin any more" : "Pin to the front",
      run: () => setPin(id, !pinned),
    },
    {
      icon: <CopyIcon size={17} weight="light" />,
      text: here ? "Duplicate" : "Copy to this computer",
      run: () => void copyHere(id),
    },
    ...(mine
      ? [
          {
            icon: <IntersectIcon size={17} weight="light" />,
            text: "Take out doubles",
            off: songs.length < 2,
            run: () => void withoutDoubles(id, songs),
          },
        ]
      : []),
    {
      icon: <ExportIcon size={17} weight="light" />,
      text: "Give away",
      off: !songs.length,
      more: () => giveMenu((way) => void giveList({ title, ...about }, songs, way)),
    },
    "gap",
    {
      icon: <TrashIcon size={17} weight="light" />,
      text: mine ? "Delete this playlist" : "Take out of the library",
      run: () => (here ? dropHere(id) : askDrop({ id, title, mine })),
    },
  ];
  return { name, rename: mine ? rename : undefined, menu };
}

export const AddSongs = ({ id }: { id: string }) => (
  <Button onClick={() => addSongs(id)}>
    <PlusIcon size={16} />
    Add songs
  </Button>
);

export function PlaylistPage({ id }: { id: string }) {
  const loaded = useLoad(`playlist ${id}`, () => catalog.playlist(id));
  const list = loaded.is === "ready" ? loaded.data : null;
  const { name, rename, menu } = useList(id, list?.title ?? "", list?.owner === "You");
  const show = (p: Playlist): Shown => ({
    ...showPlaylist(p),
    name,
    rename,
    list: p.edit ? id : undefined,
    add: p.edit ? () => addSongs(id) : undefined,
    more: p.edit && <AddSongs id={id} />,
    menu: menu(p.songs),
  });
  return <ListPage label="Playlist" loaded={loaded} show={show} columns="list" keep={id} />;
}

export function LikedPage() {
  const loaded = useLiked();
  return <ListPage label="Liked songs" loaded={loaded} show={showLiked} columns="list" free />;
}
