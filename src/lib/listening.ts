import type { Play } from "./history";
import type { AlbumRef, ArtistRef, Song } from "./types";

export type Span = "month" | "half" | "year" | "all";
const DAY = 86_400_000;

export interface Column {
  from: number;
  to: number;
  seconds: number;
}
export interface Listening {
  seconds: number;
  plays: number;
  songs: number;
  artists: number;
  hours: number[];
  columns: Column[];
  step: 1 | 7 | 30;
  topSongs: { song: Song; times: number }[];
  topArtists: { artist: ArtistRef; cover: string | null; seconds: number; times: number }[];
  topAlbums: { album: AlbumRef; artists: ArtistRef[]; seconds: number }[];
}

const midnight = (at: number, days = 0) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
};

export function begin(span: Span, plays: Play[], now: number) {
  if (span === "all") return midnight(plays[0]?.at ?? now);
  return midnight(now, -{ month: 27, half: 181, year: 363 }[span]);
}

function columns(from: number, now: number): [Column[], Listening["step"]] {
  const days = Math.round((midnight(now) - from) / DAY) + 1;
  const step = days <= 45 ? 1 : days <= 400 ? 7 : 30;
  const out: Column[] = [];
  if (step === 30) {
    const first = new Date(from);
    for (let m = 0; ; m++) {
      const start = new Date(first.getFullYear(), first.getMonth() + m, 1).getTime();
      if (start > now) break;
      const to = new Date(first.getFullYear(), first.getMonth() + m + 1, 1).getTime() - 1;
      out.push({ from: start, to, seconds: 0 });
    }
    return [out, step];
  }
  for (let end = midnight(now, 1); end > from; end = midnight(end, -step))
    out.unshift({ from: midnight(end, -step), to: end - 1, seconds: 0 });
  return [out, step];
}

function best<T extends { seconds: number }>(all: Map<string, T>, count: number) {
  return [...all.values()].sort((a, b) => b.seconds - a.seconds).slice(0, count);
}

export function listening(all: Play[], span: Span, now: number): Listening {
  const from = begin(span, all, now);
  const plays = all.filter((p) => p.at >= from && p.at <= now);
  const [cols, step] = columns(from, now);
  const hours = Array<number>(24).fill(0);
  const songs = new Map<string, { song: Song; times: number; seconds: number }>();
  const artists = new Map<string, Listening["topArtists"][number]>();
  const covers = new Map<string, Map<string, number>>();
  const albums = new Map<string, Listening["topAlbums"][number]>();
  let seconds = 0;
  let col = 0;
  for (const { at, song } of plays) {
    seconds += song.seconds;
    hours[new Date(at).getHours()] += song.seconds;
    while (col < cols.length - 1 && at > cols[col].to) col++;
    cols[col].seconds += song.seconds;
    const s = songs.get(song.id) ?? { song, times: 0, seconds: 0 };
    songs.set(song.id, { song, times: s.times + 1, seconds: s.seconds + song.seconds });
    for (const artist of song.artists) {
      const a = artists.get(artist.id) ?? { artist, cover: null, seconds: 0, times: 0 };
      artists.set(artist.id, { ...a, seconds: a.seconds + song.seconds, times: a.times + 1 });
      if (song.album.cover && artist === song.artists[0]) {
        const own = covers.get(artist.id) ?? new Map<string, number>();
        covers.set(artist.id, own.set(song.album.cover, (own.get(song.album.cover) ?? 0) + 1));
      }
    }
    const b = albums.get(song.album.id);
    albums.set(song.album.id, {
      album: song.album,
      artists: b?.artists ?? song.artists.slice(0, 1),
      seconds: (b?.seconds ?? 0) + song.seconds,
    });
  }
  return {
    seconds,
    plays: plays.length,
    songs: songs.size,
    artists: artists.size,
    hours,
    columns: cols,
    step,
    topSongs: [...songs.values()]
      .sort((a, b) => b.times - a.times || b.seconds - a.seconds)
      .slice(0, 10),
    topArtists: best(artists, 8).map((a) => ({
      ...a,
      cover: [...(covers.get(a.artist.id) ?? [])].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null,
    })),
    topAlbums: best(albums, 6),
  };
}

export function favouriteTime(hours: number[]) {
  let at = 0;
  let most = -1;
  for (let h = 0; h < 24; h++) {
    const sum = hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24];
    if (sum > most) {
      most = sum;
      at = h;
    }
  }
  return at;
}
