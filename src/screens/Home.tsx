import {
  ChartDonutIcon,
  FolderOpenIcon,
  HeartIcon,
  LayoutIcon,
  LinkSimpleIcon,
  MagnifyingGlassIcon,
  MicrophoneStageIcon,
  SoundcloudLogoIcon,
  UserIcon,
  YoutubeLogoIcon,
} from "@phosphor-icons/react";
import { Fragment, type ReactNode, type RefObject } from "react";
import { Artists } from "@/components/Artists";
import { useShown } from "@/components/arranged";
import { Cover } from "@/components/Cover";
import { CoverFour } from "@/components/CoverFour";
import { Crate, type Item } from "@/components/Crate";
import { albumMenu, cardMenu, carry, carryShelf, shelfMenu } from "@/components/cardMenu";
import { Head } from "@/components/Head";
import { Like } from "@/components/Like";
import { Liquid } from "@/components/lyrics/Liquid";
import { LiveLine } from "@/components/lyrics/LiveLine";
import { PlayPause } from "@/components/PlayPause";
import { useLightCover } from "@/components/Room";
import { Sleeve } from "@/components/Sleeve";
import { SongList } from "@/components/SongList";
import { likeAll, songMenu } from "@/components/songMenu";
import { Button, menuAt } from "@/components/ui";
import { Blocks } from "@/ext/Blocks";
import { useExtensions } from "@/ext/host";
import { hasLibrary, useAccount } from "@/lib/account";
import { askLink } from "@/lib/bring";
import { catalog } from "@/lib/catalog";
import { wantWeb } from "@/lib/consent";
import { grab } from "@/lib/drag";
import { takeOff } from "@/lib/flight";
import { count, partOfDay, time } from "@/lib/format";
import { lately as playedLately, useHistory } from "@/lib/history";
import { useLoad } from "@/lib/hooks";
import { useLiked } from "@/lib/liked";
import { names } from "@/lib/names";
import { go } from "@/lib/nav";
import { useOwn } from "@/lib/own";
import { useTheme } from "@/lib/own-themes";
import { playCard } from "@/lib/play";
import { position, useCurrent, usePlayer } from "@/lib/player";
import { playShelf, routeOf, useShelf } from "@/lib/shelf";
import type { AlbumCard, Home as Data, ListCard, Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { themeOf } from "@/themes";
import { faceOf, ShelfCard, takeOf } from "./Library";
import { MixCard, mixMenu, useFilled } from "./Mixes";
import { Card, Empty, Page, Wait } from "./parts";

const sizeOf = (title: string) => (title.length <= 16 ? "l" : title.length <= 34 ? "m" : "s");

function Marquee({ song, waiting }: { song: Song; waiting: boolean }) {
  const playing = usePlayer((s) => s.playing) && waiting;
  const { toggle, play } = usePlayer.getState();
  const at = waiting ? position() : 0;
  const light = useLightCover(song.album.cover);
  const { Art = Sleeve, flat, light: paper } = themeOf(useTheme());
  return (
    <section className="marquee" aria-label="Playing now">
      {!flat && !paper && (
        <div className="marquee-light">
          <Liquid cover={light} slow />
        </div>
      )}
      <button
        type="button"
        className="marquee-sleeve"
        data-tilts=""
        aria-label={`Open ${song.album.title}`}
        onClick={(e) => {
          takeOff(e.currentTarget.querySelector(".swap"), song.album.cover);
          go({ at: "album", id: song.album.id });
        }}
      >
        <Art cover={song.album.cover} playing={playing} />
      </button>
      <div className="marquee-t">
        <p className="marquee-when">
          {partOfDay()}
          <span>
            {playing
              ? ""
              : at > 3
                ? `you stopped at ${time(at)}`
                : waiting
                  ? "this one waits for you"
                  : "your newest like"}
          </span>
        </p>
        <h1 key={song.id} data-size={sizeOf(song.title)} title={song.title}>
          {song.title}
        </h1>
        <p className="marquee-by">
          <Artists of={song.artists} />
        </p>
        <div className="marquee-line">
          <LiveLine song={song} />
        </div>
        <div className="marquee-keys">
          <Button
            kind="main"
            className="btn-large"
            onClick={() => (waiting ? toggle() : play([song]))}
          >
            <PlayPause playing={playing} size={16} />
            {playing ? "Pause" : at > 3 ? "Keep listening" : "Play"}
          </Button>
          <Like song={song} size={23} />
          <Button kind="quiet" onClick={() => useUi.getState().set({ stage: true })}>
            <MicrophoneStageIcon size={18} weight="light" />
            Lyrics
          </Button>
          <Button kind="quiet" className="marquee-more" onClick={() => go({ at: "listening" })}>
            <ChartDonutIcon size={17} weight="light" />
            Your listening
          </Button>
        </div>
      </div>
    </section>
  );
}

function Lists({ liked }: { liked: ListCard | null }) {
  const loaded = useLiked();
  const songs = loaded.is === "ready" ? loaded.data : null;
  const mixes = useFilled(songs).filter((m) => m.songs.length > 0);
  const files = useOwn((s) => s.songs);
  const all = useShelf();
  const items: Item[] = [
    ...(liked
      ? [
          {
            id: "liked",
            title: liked.title,
            sub: count(liked.count, "song"),
            cover: liked.cover,
            face: (
              <span className="crate-liked">
                {songs ? <CoverFour songs={songs} shown={98} /> : <Cover src={liked.cover} />}
                <i>
                  <HeartIcon size={26} weight="fill" />
                </i>
              </span>
            ),
            open: () => go({ at: "liked" }),
            play: () => (songs ? usePlayer.getState().play(songs) : playCard.playlist("liked")),
            menu: () => cardMenu(songs ?? catalog.liked, () => go({ at: "liked" })),
            load: () => carry(liked.title, liked.cover, async () => songs ?? catalog.liked()),
            take: { say: () => "Like", drop: (fallen: Song[]) => likeAll(fallen) },
          },
        ]
      : []),
    ...all.slice(0, 14).map((list) => ({
      id: list.id,
      title: list.title,
      sub: `${count(list.count, "song")}${list.from ? `, ${list.from}` : ""}`,
      cover: list.cover,
      face: faceOf(list, 98) ?? <Cover src={list.cover} shown={196} tilt={5} />,
      open: () => go(routeOf(list)),
      play: list.count ? () => void playShelf(list.id) : undefined,
      menu: () => shelfMenu(list),
      load: () => carryShelf(list),
      take: takeOf(list),
    })),
    ...(files.length
      ? [
          {
            id: "files",
            title: "My files",
            sub: count(files.length, "song"),
            cover: null,
            face: <CoverFour songs={files} shown={98} />,
            open: () => go({ at: "files", id: "" }),
            play: () => usePlayer.getState().play(files, 0),
            menu: () => cardMenu(files, () => go({ at: "files", id: "" })),
          },
        ]
      : []),
    ...mixes.slice(0, 7).map(({ mix, songs: own }) => ({
      id: mix.id,
      title: mix.title,
      sub: `${count(own.length, "song")}, a mix that fills itself`,
      cover: own[0]?.album.cover ?? null,
      face: <CoverFour songs={own} shown={98} />,
      open: () => go({ at: "mix", id: mix.id }),
      play: () => usePlayer.getState().play(own, 0, false),
      menu: () => mixMenu(mix, own),
      load: () => carry(mix.title, own[0]?.album.cover ?? null, async () => own),
    })),
  ];
  if (items.length < 1) return null;
  return (
    <>
      <div className="head-row">
        <Head>Your crate</Head>
        <Button kind="quiet" onClick={() => go({ at: "library", id: "playlists" })}>
          Whole library
        </Button>
      </div>
      <Crate items={items} label="Playlists and mixes" />
    </>
  );
}

function Bones() {
  return (
    <>
      <div className="marquee marquee-bones">
        <span className="bone size-[252px] rounded-xl" />
        <div className="marquee-t">
          <span className="bone h-4 w-36" />
          <span className="bone mt-5 h-16 w-96" />
          <span className="bone mt-4 h-4 w-44" />
          <span className="bone mt-auto h-12 w-40 rounded-full" />
        </div>
      </div>
      <span className="bone mt-10 mb-6 h-6 w-40" />
      <div className="shelf">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="bone aspect-square rounded-[10px]" />
        ))}
      </div>
    </>
  );
}

const year = (at: number | undefined) => (at ? new Date(at).getFullYear() : 0);

function Memories({ songs }: { songs: Song[] }) {
  return (
    <>
      <Head>You liked these around this day</Head>
      <div className="memories">
        {songs.slice(0, 8).map((song, i) => (
          <button
            key={song.id}
            type="button"
            className="memory"
            title={`${song.title}, ${names(song.artists)}`}
            onClick={() => usePlayer.getState().play(songs, i, false)}
            onContextMenu={menuAt(() =>
              songMenu([song], () => usePlayer.getState().play(songs, i, false)),
            )}
            onPointerDown={(e) =>
              grab(e, () => ({ songs: [song], title: song.title, covers: [song.album.cover] }))
            }
          >
            <Cover src={song.album.cover} size={52} />
            <span>
              <b>{song.title}</b>
              <small>{names(song.artists)}</small>
            </span>
            <em>{year(song.addedAt)}</em>
          </button>
        ))}
      </div>
    </>
  );
}

const WAYS: [icon: ReactNode, title: string, sub: string, run: () => void][] = [
  [
    <MagnifyingGlassIcon key="i" size={24} weight="light" />,
    "Search for a song",
    "On YouTube Music and SoundCloud",
    () => wantWeb(() => useUi.setState({ search: true })),
  ],
  [
    <LinkSimpleIcon key="i" size={24} weight="light" />,
    "Bring in a playlist",
    "By link, from five services",
    () => askLink(),
  ],
  [
    <FolderOpenIcon key="i" size={24} weight="light" />,
    "Add your files",
    "Or drop them on this window",
    () => go({ at: "files", id: "" }),
  ],
  [
    <UserIcon key="i" size={24} weight="light" />,
    "Connect Spotify",
    "Your whole library, with Premium",
    () => go({ at: "setup" }),
  ],
  [
    <SoundcloudLogoIcon key="i" size={24} weight="light" />,
    "Connect SoundCloud",
    "Likes and playlists, without a password",
    () => useUi.setState({ linking: { place: "soundcloud", text: "" } }),
  ],
  [
    <YoutubeLogoIcon key="i" size={24} weight="light" />,
    "Connect YouTube",
    "Playlists, without a password",
    () => useUi.setState({ linking: { place: "youtube", text: "" } }),
  ],
];

function Fresh({ albums }: { albums: AlbumCard[] }) {
  return (
    <>
      <Head>New from artists you like</Head>
      <div className="shelf">
        {albums.slice(0, 6).map((a) => (
          <Card
            key={a.id}
            to={{ at: "album", id: a.id }}
            title={a.title}
            sub={names(a.artists)}
            cover={a.cover}
            onPlay={() => playCard.album(a.id)}
            menu={() => albumMenu(a)}
            load={() => carry(a.title, a.cover, () => catalog.album(a.id).then((x) => x.songs))}
          />
        ))}
      </div>
    </>
  );
}

function Some({
  title,
  songs,
  scroller,
}: {
  title: string;
  songs: Song[];
  scroller: RefObject<HTMLElement | null>;
}) {
  return (
    <>
      <Head>{title}</Head>
      <SongList label={title} songs={songs} columns="short" scroller={scroller} />
    </>
  );
}

function Cards() {
  const all = useShelf();
  if (!all.length) return null;
  return (
    <>
      <Head>Your playlists</Head>
      <div className="cards">
        {all.slice(0, 18).map((list) => (
          <ShelfCard key={list.id} list={list} />
        ))}
      </div>
    </>
  );
}

function MixCards() {
  const loaded = useLiked();
  const mixes = useFilled(loaded.is === "ready" ? loaded.data : null).filter((m) => m.songs.length);
  if (!mixes.length) return null;
  return (
    <>
      <Head>Your mixes</Head>
      <div className="cards">
        {mixes.slice(0, 12).map((m) => (
          <MixCard key={m.mix.id} {...m} />
        ))}
      </div>
    </>
  );
}

function ExtSection({ id }: { id: string }) {
  const [, ext, place] = id.split(" ");
  const section = useExtensions((s) => s.running[ext]?.sections.find((x) => x.id === place));
  if (!section) return null;
  return (
    <>
      {section.title && <Head>{section.title}</Head>}
      <div className="xb">
        <Blocks id={ext} blocks={section.blocks} />
      </div>
    </>
  );
}

function Sections({ parts }: { parts: Record<string, ReactNode> }) {
  const shown = useShown("home");
  return shown.map(({ id }) => (
    <Fragment key={id}>{id.startsWith("ext ") ? <ExtSection id={id} /> : parts[id]}</Fragment>
  ));
}

function HomeAlone({ scroller }: { scroller: RefObject<HTMLElement | null> }) {
  const plays = useHistory((s) => s.plays);
  const current = useCurrent();
  const played = playedLately(plays, 12);
  const liked = useLiked();
  const many = liked.is === "ready" ? liked.data.length : 0;
  const newest = liked.is === "ready" ? (liked.data[0]?.album.cover ?? null) : null;
  const heart = { id: "liked", title: "Liked songs", owner: "You", cover: newest, count: many };
  const ways = (
    <div className="ways">
      {WAYS.map(([icon, title, sub, run]) => (
        <button key={title} type="button" data-slime="" onClick={run}>
          {icon}
          <span>
            <b>{title}</b>
            <small>{sub}</small>
          </span>
        </button>
      ))}
    </div>
  );
  return (
    <>
      {!current && <h1 className="hero alone-hero">What do you want to hear?</h1>}
      {!current && ways}
      <Sections
        parts={{
          stage: current && <Marquee song={current} waiting />,
          crate: <Lists liked={many ? heart : null} />,
          playlists: <Cards />,
          mixes: <MixCards />,
          lately: played.length > 0 && (
            <Some title="Played lately" songs={played} scroller={scroller} />
          ),
        }}
      />
      {current && ways}
    </>
  );
}

export function Home() {
  const inside = useAccount((s) => hasLibrary(s.is) || !s.known);
  const loaded = useLoad<Data>("home", catalog.home);
  const plays = useHistory((s) => s.plays);
  const current = useCurrent();
  return (
    <Page label="Home">
      {(scroller) => (
        <>
          {!inside && <HomeAlone scroller={scroller} />}
          {inside && (
            <Wait on={loaded} bones={<Bones />}>
              {({ liked, playlists, fresh, lately, memories }) => {
                const shown = current ?? lately[0];
                const played = playedLately(plays, 8);
                if (!shown && !liked && playlists.length === 0)
                  return (
                    <Empty title="Your library is empty">
                      <p>Search for a song you like and press the heart.</p>
                    </Empty>
                  );
                return (
                  <Sections
                    parts={{
                      stage: shown && <Marquee song={shown} waiting={!!current} />,
                      crate: <Lists liked={liked} />,
                      playlists: <Cards />,
                      mixes: <MixCards />,
                      fresh: fresh.length > 0 && <Fresh albums={fresh} />,
                      memories: memories.length > 0 && <Memories songs={memories} />,
                      lately:
                        played.length > 2 ? (
                          <Some title="Played lately" songs={played} scroller={scroller} />
                        ) : (
                          lately.length > 0 && (
                            <Some title="Your newest likes" songs={lately} scroller={scroller} />
                          )
                        ),
                    }}
                  />
                );
              }}
            </Wait>
          )}
          <Button
            kind="quiet"
            className="home-arrange"
            onClick={() => useUi.setState({ arranging: true })}
          >
            <LayoutIcon size={17} weight="light" />
            Arrange this page
          </Button>
        </>
      )}
    </Page>
  );
}
