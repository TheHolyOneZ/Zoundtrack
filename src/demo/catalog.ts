import { moveSongs, withoutSongs, withSongs } from "@/lib/entries";
import { flag } from "@/lib/flags";
import type {
  Album,
  AlbumCard,
  Artist,
  ArtistCard,
  Catalog,
  Found,
  Home,
  Line,
  ListCard,
  Lyrics,
  Playlist,
  Song,
} from "@/lib/types";
import { LISTS, NIGHT_FERRY, RECORDS } from "./records";

const slug = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-");
const cover = (n: number) => `/demo/c-${String(n).padStart(2, "0")}.jpg`;
const roll = (a: number, b: number) => (Math.imul(a + 17, 7919) ^ Math.imul(b + 5, 104729)) >>> 0;

const albums: Album[] = RECORDS.map(([n, artist, title, year, titles], r) => {
  const ref = { id: slug(`${title}-${n}`), title, cover: cover(n), year };
  const artists = [{ id: slug(artist), name: artist }];
  const songs = titles.split("|").map((name, i): Song => {
    const guest = roll(r, i) % 9 === 4 ? RECORDS[(r + 5) % RECORDS.length][1] : null;
    return {
      id: `${ref.id}-${i}`,
      title: name,
      artists: guest && guest !== artist ? [...artists, { id: slug(guest), name: guest }] : artists,
      album: ref,
      seconds: 128 + (roll(r, i) % 201),
      number: i + 1,
      explicit: roll(r, i) % 13 === 2,
    };
  });
  return { ...ref, artists, songs };
});

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 30, 21, 40).getTime();
let playlists: Playlist[] = LISTS.map(([title, owner, about, picture, songs], p) => ({
  id: slug(title),
  title,
  owner,
  about,
  cover: picture === null ? null : cover(picture),
  edit: owner === "You",
  songs: songs.map(([r, i], at) => ({
    ...albums[r].songs[i % albums[r].songs.length],
    addedAt: NOW - (at * 9 + p * 31 + 2) * DAY,
  })),
}));

const albumCard = ({ songs: _, ...card }: Album): AlbumCard => card;
const listCard = ({ id, title, owner, cover, edit, songs }: Playlist): ListCard => ({
  id,
  title,
  owner,
  cover,
  edit,
  count: songs.length,
});
const artistCard = ({ id, name, picture }: Artist): ArtistCard => ({
  id,
  name,
  picture,
  count: albums.flatMap((a) => a.songs).filter((s) => s.artists.some((a) => a.id === id)).length,
});

const artists: Artist[] = [...new Set(RECORDS.map((r) => r[1]))].map((name) => {
  const own = albums.filter((a) => a.artists[0].name === name).sort((x, y) => y.year - x.year);
  const popular = own
    .flatMap((a) => a.songs)
    .sort((x, y) => roll(x.seconds, 3) - roll(y.seconds, 3));
  return {
    id: slug(name),
    name,
    picture: own.at(-1)?.cover ?? null,
    popular: popular.slice(0, 5),
    albums: own.map(albumCard),
    singles: [],
  };
});

const liked: Song[] = albums
  .flatMap((a) => a.songs)
  .sort((x, y) => roll(x.seconds, x.number) - roll(y.seconds, y.number))
  .map((song, i) => ({ ...song, addedAt: NOW - (i * 3 + 1) * DAY }));

function worst() {
  const long = {
    id: "long",
    name: "Bartholomäus Wiśniewska-Kowalczyk & the Northern Counties Philharmonic Youth Orchestra",
  };
  const ref = {
    id: "worst",
    title:
      "Symphony No. 9 in D minor, Op. 125 “Choral”: Original Motion Picture Soundtrack (Super Deluxe 50th Anniversary Edition) [Remastered 2019]",
    cover: null,
    year: 1973,
  };
  const names = [
    "IV. Finale: Presto – Allegro assai – Alla marcia – Andante maestoso – Allegro energico, sempre ben marcato (Live at the Concertgebouw, 14 March 1973)",
    "?",
    "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft",
    "שיר לילה",
    "ใจเย็นๆ นะ (Remix)",
    "Ấm áp mùa đông",
    "👩‍👩‍👧‍👦🔥",
    "a",
  ];
  const songs = names.map(
    (title, i): Song => ({
      id: `w${i}`,
      title,
      artists: i % 3 === 0 ? [long, { id: "q", name: "Q" }, long] : [{ id: "q", name: "Q" }],
      album: i % 2 ? ref : { ...ref, title: "I", id: "i" },
      seconds: [3725, 9, 612, 187, 200, 233, 64, 5999][i],
      number: i + 1,
      explicit: i % 2 === 0,
      addedAt: NOW - i * 900 * DAY,
    }),
  );
  const album: Album = { ...ref, artists: [long, { id: "q", name: "Q" }], songs };
  const list = (id: string, title: string, about: string): Playlist => ({
    id,
    title,
    owner: "bartholomew.fitzgerald.northwind.holdings.1987",
    about,
    cover: null,
    songs,
  });
  const lists = [
    list(
      "wl",
      "every song i have ever loved since 2009 in no particular order whatsoever, please do not judge",
      "Line one of a description that somebody wrote while waiting for a very long flight, with a link https://example.com/a/very/long/path/that/never/ends/and/has/no/spaces and more after it.",
    ),
    list("w1", "x", ""),
    ...playlists,
  ];
  const artist: Artist = {
    ...long,
    picture: null,
    popular: songs.slice(0, 5),
    albums: [album, ...albums.slice(0, 2)].map(albumCard),
    singles: [],
  };
  return { album, lists, artist, songs };
}

const has = (text: string, ...words: string[]) => words.some((w) => w.toLowerCase().includes(text));

function answer<T>(make: () => T, empty: T): Promise<T> {
  const state = flag("state");
  if (state === "loading") return new Promise(() => {});
  if (state === "error") return Promise.reject(new Error("offline"));
  if (state === "empty") return Promise.resolve(empty);
  return Promise.resolve(make());
}

const find = <T extends { id: string }>(list: T[], id: string) =>
  list.find((x) => x.id === id) ?? list[0];
const isWorst = () => flag("data") === "worst";

function sung(at: number, text: string, next: number): Line {
  const parts = text.split(" ");
  const end = Math.min(next - 0.4, at + 0.6 + text.length * 0.11);
  const letters = parts.reduce((n, w) => n + w.length + 1, 0);
  let past = 0;
  const words = parts.map((word, i) => {
    const start = at + ((end - at) * past) / letters;
    past += word.length + 1;
    return { at: start, text: i < parts.length - 1 ? `${word} ` : word };
  });
  return { at, end, text, words };
}

let made = 0;
const known = (ids: string[]) =>
  ids.flatMap((id) => albums.flatMap((a) => a.songs).find((s) => s.id === id) ?? []);
const change = (id: string, make: (list: Playlist) => Playlist) => {
  playlists = playlists.map((l) => (l.id === id ? make(l) : l));
};

export const demo: Catalog = {
  home: () =>
    answer<Home>(
      () => {
        const w = isWorst() ? worst() : null;
        const picks = (all: [number, number][]) => all.map(([a, s]) => albums[a].songs[s]);
        return {
          liked: {
            id: "liked",
            title: "Liked songs",
            owner: "You",
            cover: cover(21),
            count: liked.length,
          },
          playlists: (w?.lists ?? playlists).map(listCard),
          fresh: (w
            ? [w.album, ...albums.slice(3, 8)]
            : [20, 22, 8, 3, 15, 12].map((i) => albums[i])
          ).map(albumCard),
          lately: w
            ? w.songs
            : picks([
                [5, 0],
                [0, 4],
                [19, 0],
                [12, 3],
                [14, 0],
                [10, 3],
              ]),
          memories: w
            ? w.songs
            : picks([
                [13, 0],
                [2, 1],
                [16, 3],
                [7, 1],
                [11, 4],
                [4, 0],
                [17, 2],
                [9, 3],
              ]).map((song, i) => ({ ...song, addedAt: NOW - (1 + (i % 4)) * 365.25 * DAY })),
        };
      },
      { liked: null, playlists: [], fresh: [], lately: [], memories: [] },
    ),
  library: () =>
    answer(
      () => {
        const w = isWorst() ? worst() : null;
        return {
          playlists: (w?.lists ?? playlists).map(listCard),
          albums: (w ? [w.album, ...albums] : albums).map(albumCard),
          artists: (w ? [w.artist, ...artists] : artists).map(artistCard),
        };
      },
      { playlists: [], albums: [], artists: [] },
    ),
  liked: () =>
    answer(() => {
      if (isWorst()) return worst().songs;
      if (flag("data") !== "huge") return liked;
      return Array.from({ length: 10_000 }, (_, i) => ({
        ...liked[i % liked.length],
        id: `h${i}`,
      }));
    }, []),
  album: (id) =>
    answer(() => (isWorst() ? worst().album : find(albums, id)), { ...albums[0], songs: [] }),
  playlist: (id) =>
    answer(() => (isWorst() ? worst().lists[0] : find(playlists, id)), {
      ...playlists[0],
      about: "",
      songs: [],
    }),
  artist: (id) =>
    answer(() => (isWorst() ? worst().artist : find(artists, id)), {
      ...artists[0],
      popular: [],
      albums: [],
    }),
  search: (raw) =>
    answer(
      (): Found => {
        const text = raw.trim().toLowerCase();
        if (isWorst()) {
          const w = worst();
          return {
            songs: w.songs,
            albums: [albumCard(w.album)],
            artists: [artistCard(w.artist)],
            playlists: w.lists.slice(0, 2).map(listCard),
          };
        }
        return {
          songs: albums
            .flatMap((a) => a.songs)
            .filter((s) => has(text, s.title, s.artists[0].name))
            .sort((x, y) => Number(has(text, y.title)) - Number(has(text, x.title))),
          albums: albums.filter((a) => has(text, a.title, a.artists[0].name)).map(albumCard),
          artists: artists.filter((a) => has(text, a.name)).map(artistCard),
          playlists: playlists.filter((p) => has(text, p.title)).map(listCard),
        };
      },
      { songs: [], albums: [], artists: [], playlists: [] },
    ),
  radio: (id) =>
    answer(() => {
      const from = albums.findIndex((a) => a.songs.some((s) => s.id === id));
      return [2, 7, 11, 5, 14, 20, 9, 17, 3, 12]
        .map((step, i) => albums[(Math.max(0, from) + step) % albums.length].songs[i % 5])
        .filter((s) => s && s.id !== id);
    }, []),
  lyrics: (song) =>
    answer(() => {
      if (song.title !== "Night Ferry" && !isWorst()) return null;
      const timing = (flag("timing") as Lyrics["timing"] | null) ?? "words";
      const lines = NIGHT_FERRY.map(([at, text], i) => {
        const line = sung(at, text, NIGHT_FERRY[i + 1]?.[0] ?? at + 6);
        return timing === "words" ? line : { at: timing === "none" ? 0 : at, text };
      });
      return { source: "LRCLIB", timing, instrumental: false, lines };
    }, null),
  like: () => Promise.resolve(),
  listNew: (title, songs) =>
    answer(() => {
      const id = `made-${++made}`;
      const list = { id, title, owner: "You", about: "", cover: null, edit: true, songs: [] };
      playlists = [withSongs(list, known(songs)), ...playlists];
      return id;
    }, ""),
  listAdd: (id, songs) =>
    answer(() => {
      const before = find(playlists, id).songs.length;
      change(id, (l) => withSongs(l, known(songs)));
      return find(playlists, id).songs.length - before;
    }, 0),
  listRemove: (id, songs) =>
    answer(() => {
      const gone = songs.map((s) => ({ ...known([s.id])[0], addedAt: s.at ?? undefined }));
      change(id, (l) => withoutSongs(l, gone));
      return songs.length;
    }, 0),
  listMove: (id, songs, before) =>
    answer(
      () => change(id, (l) => ({ ...l, songs: moveSongs(l.songs, songs, before) })),
      undefined,
    ),
  listName: (id, title) => answer(() => change(id, (l) => ({ ...l, title })), undefined),
  listForget: (id) =>
    answer(() => {
      playlists = playlists.filter((l) => l.id !== id);
    }, undefined),
};

export function demoPlays() {
  if (flag("state") === "empty") return [];
  const all: { at: number; song: Song }[] = [];
  const loved = [1, 5, 1, 0, 14, 1, 19, 5, 12, 3, 0, 22];
  const hours = [21, 20, 22, 19, 21, 8, 13, 17, 20, 7, 23, 16];
  const now = Date.now();
  for (let day = 420; day >= 0; day--) {
    const mood = roll(day >> 4, 3) % 5;
    const songs = (roll(day, 1) % 9) + (roll(day, 2) % 4) * mood;
    for (let i = 0; i < songs; i++) {
      const r = roll(day * 31 + i, i * 7 + 3);
      const album = albums[r % 3 ? loved[r % loved.length] : r % albums.length];
      const at = new Date(now - day * DAY);
      at.setHours(hours[(r >> 5) % hours.length], (i * 5) % 60, 0, 0);
      if (at.getTime() < now) all.push({ at: at.getTime(), song: album.songs[(r >> 3) % 5] });
    }
  }
  return all.filter((p) => p.song).sort((a, b) => a.at - b.at);
}

export const firstQueue = () => {
  const cover = flag("cover");
  const chosen = cover && albums.find((a) => a.cover?.endsWith(`c-${cover.padStart(2, "0")}.jpg`));
  return isWorst() ? worst().songs : (chosen || albums[1]).songs;
};
