import { moveMany } from "./moving";
import type { Entry, Playlist, Song } from "./types";

export function withSongs(list: Playlist, songs: Song[], now = Date.now()): Playlist {
  const there = new Set(list.songs.map((s) => s.id));
  const fresh = songs.filter((s) => !there.has(s.id) && there.add(s.id));
  return {
    ...list,
    cover: list.cover ?? fresh.find((s) => s.album.cover)?.album.cover ?? null,
    songs: [...list.songs, ...fresh.map((s) => ({ ...s, addedAt: now }))],
  };
}

export function withoutSongs(list: Playlist, songs: Song[]): Playlist {
  const left = [...list.songs];
  for (const song of songs) {
    const exact = left.findIndex((s) => s.id === song.id && s.addedAt === song.addedAt);
    const at = exact >= 0 ? exact : left.findIndex((s) => s.id === song.id);
    if (at >= 0) left.splice(at, 1);
  }
  return { ...list, songs: left };
}

const placeOf = (songs: Song[], e: Entry) => {
  const exact = songs.findIndex((s) => s.id === e.id && (s.addedAt ?? null) === e.at);
  return exact >= 0 ? exact : songs.findIndex((s) => s.id === e.id);
};
export function moveSongs(songs: Song[], moved: Entry[], before: Entry | null): Song[] {
  const from = moved.map((e) => placeOf(songs, e)).filter((i) => i >= 0);
  const to = before ? placeOf(songs, before) : -1;
  return moveMany(songs, from, to < 0 ? songs.length : to);
}
