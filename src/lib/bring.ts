import { invoke } from "@tauri-apps/api/core";
import { count } from "./format";
import { fromRaw, type Raw, type Trouble, toRaw } from "./match";
import { dressSongs, useOwn } from "./own";
import type { Song } from "./types";
import { toast, useUi } from "./ui";

export interface Opened {
  kind: "song" | "list";
  from: string;
  title: string;
  about: string;
  cover: string | null;
  songs: Song[];
  cut: boolean;
  link?: string;
  profile?: boolean;
}

export const serviceOf = (link: string) =>
  /soundcloud/i.test(link)
    ? "SoundCloud"
    : /youtu/i.test(link)
      ? "YouTube"
      : /spotify/i.test(link)
        ? "Spotify"
        : /apple/i.test(link)
          ? "Apple Music"
          : /deezer/i.test(link)
            ? "Deezer"
            : "a link";

const NOBODY = "discover|you|stream|search|charts|pages|upload|settings|messages";
const CLOUD = new RegExp(
  `^(https?://)?(www\\.|m\\.)?soundcloud\\.com/(?!(${NOBODY})\\b)[\\w-]+/?([?#]|$)`,
  "i",
);
const CHANNEL = /^(https?:\/\/)?((www|m|music)\.)?youtube\.com\/(@|channel\/|c\/|user\/)/i;

const HOSTS =
  /^(https?:\/\/)?((www|m|music|open|play|on|link)\.)?(spotify\.com|spotify\.link|youtube\.com|youtu\.be|soundcloud\.com|apple\.com|deezer\.com|deezer\.page\.link)\/\S+$/i;
export const isLink = (text: string) =>
  HOSTS.test(text.trim()) || /^spotify:(track|album|playlist):\w+$/.test(text.trim());

const WHY: Record<Trouble, string> = {
  offline: "No answer. Check your connection and try it again.",
  missing: "There is nothing behind this link. Is it private?",
  changed: "This service changed its page, and Zoundtrack cannot read it any more.",
  unknown: "Zoundtrack does not know this kind of link.",
};

export async function behind(link: string): Promise<Opened> {
  const raw = await invoke<Omit<Opened, "songs"> & { songs: Raw[] }>("find_link", { link });
  return {
    ...raw,
    songs: raw.songs.map(fromRaw),
    link: link.trim(),
    profile: CLOUD.test(link.trim()),
  };
}
export const sayTrouble = (why: unknown) => WHY[why as Trouble] ?? WHY.unknown;

export async function openLink(link: string) {
  if (CHANNEL.test(link.trim()))
    return useUi.setState({ linking: { place: "youtube", text: link.trim() }, search: false });
  const away = toast("Looking behind the link");
  try {
    useUi.setState({ opened: await behind(link), search: false, into: null });
  } catch (why) {
    toast(sayTrouble(why));
  } finally {
    away();
  }
}

let busy = false;
export async function dress() {
  if (busy) return;
  busy = true;
  const tried = new Set<string>();
  try {
    for (;;) {
      const next = useOwn
        .getState()
        .lists.flatMap((l) => l.songs)
        .filter((s) => s.title && !s.album?.cover && !s.id.startsWith("file:") && !tried.has(s.id))
        .slice(0, 6);
      if (!next.length) return;
      const found = new Map<string, Partial<Song>>();
      const answers = next.map(async (song) => {
        tried.add(song.id);
        const raw = await invoke<Raw | null>("find_dress", { song: toRaw(song) });
        if (!raw?.cover) return;
        const { album, isrc } = fromRaw(raw);
        found.set(song.id, {
          album: { ...album, title: song.album.title || album.title },
          isrc,
          seconds: song.seconds || raw.seconds,
        });
      });
      await Promise.allSettled(answers);
      if (found.size) dressSongs(found);
      else if (tried.size >= 24 && !found.size) return;
    }
  } finally {
    busy = false;
  }
}

export const sayCount = (o: Opened) =>
  `${count(o.songs.length, "song")} from ${o.from}${o.cut ? ", more are not shown to somebody who is not logged in" : ""}`;

export const askLink = () =>
  useUi.setState({
    prompt: {
      title: "Paste a link",
      placeholder: "https://open.spotify.com/playlist/…",
      hint: "Playlists, albums and songs from Spotify, YouTube, SoundCloud, Apple Music and Deezer",
      yes: "Open",
      run: (text) => void openLink(text),
    },
  });
