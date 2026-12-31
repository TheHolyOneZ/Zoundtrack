import {
  CaretDownIcon,
  CheckIcon,
  CloudIcon,
  FolderIcon,
  FolderMinusIcon,
  FolderOpenIcon,
  FunnelSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  SortAscendingIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { CoverFour } from "@/components/CoverFour";
import {
  albumMenu,
  artistMenu,
  cardMenu,
  carry,
  carryShelf,
  shelfMenu,
} from "@/components/cardMenu";
import { askNew } from "@/components/songMenu";
import { Field, IconButton, MenuButton, type MenuEntry, menuAt, Tabs } from "@/components/ui";
import { hasLibrary, useAccount } from "@/lib/account";
import { catalog } from "@/lib/catalog";
import { type Take, useTake } from "@/lib/drag";
import { count } from "@/lib/format";
import { useLoad } from "@/lib/hooks";
import { useLiked } from "@/lib/liked";
import { names } from "@/lib/names";
import { go, type Tab, useNav } from "@/lib/nav";
import { nameFolder, putInFolder } from "@/lib/own";
import { playCard } from "@/lib/play";
import { make, playShelf, putInto, routeOf, type Shelf, songsIn, useShelf } from "@/lib/shelf";
import type { Library as Data } from "@/lib/types";
import { type ListSort, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { newList } from "./Files";
import { MixCard, NewMix, useFilled } from "./Mixes";
import { Bones, Card, CardBones, Empty, Page, Wait } from "./parts";

const TABS: [Tab, string][] = [
  ["playlists", "Playlists"],
  ["albums", "Albums"],
  ["artists", "Artists"],
  ["mixes", "Mixes"],
  ["files", "My files"],
];
const NONE: Record<Tab, string> = {
  playlists: "Playlists you make or follow show up here.",
  albums: "Every album with a song you like shows up here.",
  artists: "Every artist with a song you like shows up here.",
  mixes: "",
  files: "",
};

function cards(data: Data, tab: Tab) {
  if (tab === "albums")
    return data.albums.map((a) => ({
      key: a.id,
      to: { at: "album", id: a.id } as const,
      title: a.title,
      sub: names(a.artists),
      cover: a.cover,
      onPlay: () => playCard.album(a.id),
      menu: () => albumMenu(a),
      load: () => carry(a.title, a.cover, () => catalog.album(a.id).then((x) => x.songs)),
    }));
  return data.artists.map((a) => ({
    key: a.id,
    to: { at: "artist", id: a.id } as const,
    title: a.name,
    sub: count(a.count, "liked song"),
    cover: a.picture,
    person: true,
    menu: () => artistMenu(a),
    load: () => carry(a.name, a.picture, () => catalog.artist(a.id).then((x) => x.popular)),
  }));
}

function More({ onSeen }: { onSeen: () => void }) {
  const box = useRef<HTMLSpanElement>(null);
  const tell = useRef(onSeen);
  tell.current = onSeen;
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && tell.current(), {
      rootMargin: "900px",
    });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  });
  return <span ref={box} className="h-px" />;
}

export const faceOf = (list: Shelf, shown?: number, size?: number) =>
  list.songs && !list.cover ? (
    <CoverFour songs={list.songs} shown={shown} size={size} />
  ) : undefined;

export const takeOf = (list: Shelf): Take | undefined =>
  list.edit
    ? {
        say: (load) => (load.from === list.id ? null : `Add to ${list.title}`),
        drop: (songs) => void putInto(list.id, songs),
      }
    : undefined;

export function ShelfCard({ list }: { list: Shelf }) {
  return (
    <Card
      to={routeOf(list)}
      title={list.title}
      sub={`${count(list.count, "song")}${list.from ? `, ${list.from}` : ""}`}
      cover={list.cover}
      face={faceOf(list)}
      pinned={list.pinned}
      onPlay={list.count ? () => void playShelf(list.id) : undefined}
      menu={() => shelfMenu(list)}
      load={() => carryShelf(list)}
      take={takeOf(list)}
    />
  );
}

function NewPlaylist({ inside }: { inside: boolean }) {
  const atSpotify = () =>
    useUi.getState().set({
      prompt: {
        title: "New playlist at Spotify",
        about: undefined,
        placeholder: "What should it be called?",
        yes: "Make it",
        run: async (title) => {
          const id = await make(title, [], "spotify");
          if (id) go({ at: "playlist", id });
        },
      },
    });
  const falls = useTake("new card", {
    say: () => "Make a playlist with it",
    drop: (songs, load) => askNew(songs, Array.isArray(load.songs) ? "" : load.title),
  });
  return (
    <div className="card card-make" {...falls}>
      <button type="button" className="card-new" onClick={newList}>
        <span>
          <PlusIcon size={26} weight="light" />
        </span>
        <b>New playlist</b>
        <small>Takes songs from everywhere</small>
      </button>
      {inside && (
        <MenuButton
          items={() => [
            {
              icon: <PlusIcon size={16} />,
              text: "New playlist here",
              run: newList,
            },
            {
              icon: <CloudIcon size={17} weight="light" />,
              text: "New playlist at Spotify",
              run: atSpotify,
            },
          ]}
        >
          <button type="button" className="card-ways" aria-label="Other ways to make a playlist">
            <CaretDownIcon size={14} />
          </button>
        </MenuButton>
      )}
    </div>
  );
}

const SORTS: [ListSort, string][] = [
  ["own", "As they are"],
  ["name", "By name"],
  ["many", "Most songs first"],
  ["new", "Newest first"],
];
const compare = new Intl.Collator("en", { sensitivity: "base", numeric: true }).compare;
function inOrder(lists: Shelf[], sort: ListSort) {
  if (sort === "own") return lists;
  const way = {
    name: (a: Shelf, b: Shelf) => compare(a.title, b.title),
    many: (a: Shelf, b: Shelf) => b.count - a.count,
    new: (a: Shelf, b: Shelf) => (b.made ?? 0) - (a.made ?? 0),
  }[sort];
  return [...lists].sort((a, b) => Number(b.pinned) - Number(a.pinned) || way(a, b));
}

function Playlists({ word }: { word: string }) {
  const inside = useAccount((s) => hasLibrary(s.is));
  const loaded = useLoad("library", catalog.library);
  const sort = useUi((s) => s.listSort);
  const all = useShelf();
  const [many, setMany] = useState(120);
  const shown = inOrder(
    all.filter((l) => !word || `${l.title} ${l.folder ?? ""}`.toLowerCase().includes(word)),
    sort,
  );
  const free = shown.filter((l) => !l.folder);
  const folders = [...new Set(shown.flatMap((l) => l.folder ?? []))].sort(compare);
  if (word && !shown.length)
    return (
      <Empty title={`No playlist with “${word}”`}>
        <p>This only filters your library. The search at the top finds everything.</p>
      </Empty>
    );
  return (
    <>
      <div className="cards">
        {!word && <NewPlaylist inside={inside} />}
        {free.slice(0, many).map((list) => (
          <ShelfCard key={list.id} list={list} />
        ))}
        {inside && loaded.is === "loading" && <Bones count={5} />}
        {free.length > many && <More onSeen={() => setMany(many + 120)} />}
      </div>
      {folders.map((name) => (
        <Folder key={name} name={name} lists={shown.filter((l) => l.folder === name)} />
      ))}
    </>
  );
}

function Folder({ name, lists }: { name: string; lists: Shelf[] }) {
  const closed = useUi((s) => s.closed.includes(name));
  const flip = () =>
    useUi.setState((s) => ({
      closed: closed ? s.closed.filter((f) => f !== name) : [...s.closed, name],
    }));
  const falls = useTake(`folder ${name}`, {
    say: (load) => (load.from ? `Into the folder ${name}` : null),
    drop: (_, load) => load.from && putInFolder([load.from], name),
  });
  const songs = async () => (await Promise.all(lists.map((l) => songsIn(l.id)))).flat();
  const menu = (): MenuEntry[] => [
    ...cardMenu(songs),
    "gap",
    {
      icon: <PencilSimpleIcon size={17} weight="light" />,
      text: "Rename the folder",
      run: () =>
        useUi.getState().set({
          prompt: {
            title: "Rename the folder",
            value: name,
            yes: "Rename",
            run: (text) => nameFolder(name, text),
          },
        }),
    },
    {
      icon: <FolderMinusIcon size={17} weight="light" />,
      text: "Remove the folder, keep its playlists",
      run: () => {
        const ids = lists.map((l) => l.id);
        nameFolder(name, "");
        done(`The folder ${name} is gone. Its playlists are still there.`, name, () =>
          putInFolder(ids, name),
        );
      },
    },
  ];
  return (
    <section className="folder" data-closed={closed || undefined} {...falls}>
      <button
        type="button"
        className="folder-head"
        aria-expanded={!closed}
        onClick={flip}
        onContextMenu={menuAt(menu)}
      >
        <CaretDownIcon size={14} />
        {closed ? (
          <FolderIcon size={20} weight="light" />
        ) : (
          <FolderOpenIcon size={20} weight="light" />
        )}
        <b>{name}</b>
        <small>{count(lists.length, "playlist")}</small>
      </button>
      {!closed && (
        <div className="cards">
          {lists.map((list) => (
            <ShelfCard key={list.id} list={list} />
          ))}
        </div>
      )}
    </section>
  );
}

function Mixes({ word }: { word: string }) {
  const loaded = useLiked();
  const all = useFilled(loaded.is === "ready" ? loaded.data : null);
  return (
    <Wait on={loaded} bones={<CardBones />}>
      {(liked) => (
        <div className="cards">
          {!word && <NewMix liked={liked} />}
          {all
            .filter(({ mix }) => mix.title.toLowerCase().includes(word))
            .map((m) => (
              <MixCard key={m.mix.id} {...m} />
            ))}
        </div>
      )}
    </Wait>
  );
}

export function Library({ tab }: { tab: Tab }) {
  const loaded = useLoad("library", catalog.library);
  const [filter, setFilter] = useState("");
  const sort = useUi((s) => s.listSort);
  const [many, setMany] = useState(120);
  const word = filter.trim().toLowerCase();
  return (
    <Page label="Library">
      {() => (
        <>
          <div className="title-row">
            <h1 className="hero">Library</h1>
            <Tabs
              label="Library"
              value={tab}
              options={TABS}
              onChange={(id) =>
                id === "files"
                  ? go({ at: "files", id: "" })
                  : useNav.getState().replace({ at: "library", id })
              }
            />
            <span className="title-field">
              {tab === "playlists" && (
                <MenuButton
                  items={() =>
                    SORTS.map(([id, text]) => ({
                      icon: <CheckIcon size={15} style={{ opacity: id === sort ? 1 : 0 }} />,
                      text,
                      run: () => useUi.getState().set({ listSort: id }),
                    }))
                  }
                >
                  <IconButton label="Sort playlists" size="sm">
                    <SortAscendingIcon size={18} weight="light" />
                  </IconButton>
                </MenuButton>
              )}
              <Field
                label="Filter library"
                icon={<FunnelSimpleIcon size={16} />}
                placeholder={`Filter ${tab}`}
                value={filter}
                onChange={setFilter}
              />
            </span>
          </div>
          {tab === "playlists" ? (
            <Playlists word={word} />
          ) : tab === "mixes" ? (
            <Mixes word={word} />
          ) : (
            <Wait on={loaded} bones={<CardBones person={tab === "artists"} />}>
              {(data) => {
                const all = cards(data, tab);
                const shown = all.filter(
                  (c) => !word || `${c.title} ${c.sub}`.toLowerCase().includes(word),
                );
                if (all.length === 0)
                  return (
                    <Empty title={`No ${tab} yet`}>
                      <p>{NONE[tab]}</p>
                    </Empty>
                  );
                if (shown.length === 0)
                  return (
                    <Empty title={`No ${tab} with “${filter.trim()}”`}>
                      <p>This only filters your library. The search at the top finds everything.</p>
                    </Empty>
                  );
                return (
                  <div className="cards">
                    {shown.slice(0, many).map(({ key, ...card }) => (
                      <Card key={key} {...card} />
                    ))}
                    {shown.length > many && <More onSeen={() => setMany(many + 120)} />}
                  </div>
                );
              }}
            </Wait>
          )}
        </>
      )}
    </Page>
  );
}
