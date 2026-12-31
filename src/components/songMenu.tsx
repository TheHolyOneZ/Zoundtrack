import {
  ArrowsClockwiseIcon,
  BroadcastIcon,
  FolderOpenIcon,
  HeartIcon,
  InfoIcon,
  LinkSimpleIcon,
  ListPlusIcon,
  PencilSimpleIcon,
  PlayIcon,
  PlaylistIcon,
  PlusIcon,
  QueueIcon,
  SlidersHorizontalIcon,
  TagIcon,
  UserIcon,
  VinylRecordIcon,
} from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { ExtIcon } from "@/ext/Blocks";
import { callWithSong, useExtensions } from "@/ext/host";
import { remembered } from "@/lib/catalog";
import { count } from "@/lib/format";
import { go } from "@/lib/nav";
import { isFile, useOwn } from "@/lib/own";
import { usePlayer } from "@/lib/player";
import { make, putInto, say } from "@/lib/shelf";
import { linkOf, sourceOf } from "@/lib/sources";
import type { Library, Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import type { MenuEntry } from "./ui";

const LAST = "last-lists";
export function usedLately(id?: string): string[] {
  let all: string[] = [];
  try {
    all = JSON.parse(localStorage.getItem(LAST) ?? "[]");
  } catch {}
  if (id) {
    all = [id, ...all.filter((x) => x !== id)].slice(0, 12);
    localStorage.setItem(LAST, JSON.stringify(all));
  }
  return all;
}

export type Some = Song[] | (() => Promise<Song[]>);
export function withSome(some: Some, run: (songs: Song[]) => void) {
  if (Array.isArray(some)) return run(some);
  some().then(
    (songs) => (songs.length ? run(songs) : toast("There is nothing in it")),
    () => toast("This could not be loaded. Check your connection."),
  );
}

export const askNew = (some: Some, value = "") =>
  useUi.getState().set({
    prompt: {
      title: Array.isArray(some) && some.length ? `New playlist with ${say(some)}` : "New playlist",
      value,
      placeholder: "What should it be called?",
      yes: "Make it",
      run: (title) =>
        withSome(some, async (songs) => {
          const id = await make(title, songs);
          if (!id) return;
          usedLately(id);
          toast(`${title} is ready, with ${count(songs.length, "song")}`, {
            text: "Open",
            run: () => go({ at: "own", id }),
          });
        }),
    },
  });

export function targets(some: Some): MenuEntry[] {
  const { lists, pins } = useOwn.getState();
  const cards = (remembered("library") as Library | undefined)?.playlists.filter((l) => l.edit);
  const lately = usedLately();
  const all = [
    ...lists.map((l) => ({ id: l.id, title: l.title, side: "" })),
    ...(cards ?? []).map((l) => ({ id: l.id, title: l.title, side: "Spotify" })),
  ];
  const rank = (id: string) => {
    const at = lately.indexOf(id);
    return at >= 0 ? at : pins.includes(id) ? 50 : 100;
  };
  all.sort((a, b) => rank(a.id) - rank(b.id));
  return [
    {
      icon: <PlusIcon size={16} />,
      text: "New playlist",
      run: () => askNew(some),
    },
    ...(all.length ? (["gap"] as const) : []),
    ...all.slice(0, 11).map(
      (l): MenuEntry => ({
        icon: <PlaylistIcon size={17} weight="light" />,
        text: l.title,
        side: l.side,
        run: () =>
          withSome(some, (songs) => {
            usedLately(l.id);
            void putInto(l.id, songs);
          }),
      }),
    ),
    "gap",
    {
      icon: <SlidersHorizontalIcon size={17} weight="light" />,
      text: "All playlists and tags",
      run: () => withSome(some, (songs) => useUi.getState().set({ keeping: { songs } })),
    },
  ];
}

export function likeAll(songs: Song[]) {
  const { liked, like } = usePlayer.getState();
  const without = songs.filter((s) => !liked.has(s.id));
  const change = without.length ? without : songs;
  for (const s of change) like(s.id, s);
  const text = `${without.length ? "Liked" : "Took the heart from"} ${say(change)}`;
  if (change.length > 1 || !without.length)
    done(text, "the hearts", () => {
      for (const s of change) usePlayer.getState().like(s.id, s);
    });
}

export function addAll(songs: Song[], next: boolean) {
  const { queue } = usePlayer.getState();
  const { addNext, addLater } = usePlayer.getState();
  for (const s of next ? [...songs].reverse() : songs) (next ? addNext : addLater)(s);
  done(
    next
      ? `${say(songs)} ${songs.length === 1 ? "plays" : "play"} next`
      : `Added ${say(songs)} to the queue`,
    say(songs),
    () => usePlayer.setState((s) => ({ queue: { ...queue, at: s.queue.at } })),
  );
}

export function songMenu(songs: Song[], play: () => void): MenuEntry[] {
  const player = usePlayer.getState();
  const [song] = songs;
  const one = songs.length === 1;
  const loved = songs.every((s) => player.liked.has(s.id));
  const [artist] = song.artists;
  const link = one ? linkOf(song) : null;
  const more = one
    ? Object.entries(useExtensions.getState().running).flatMap(([id, r]) =>
        r.menu.map((m) => ({
          icon: <ExtIcon name={m.icon} />,
          text: m.title,
          run: () => callWithSong(id, m.call, song),
        })),
      )
    : [];
  return [
    {
      icon: <PlayIcon size={17} weight="light" />,
      text: one ? "Play" : `Play these ${songs.length}`,
      run: play,
    },
    {
      icon: <QueueIcon size={17} weight="light" />,
      text: "Play next",
      run: () => addAll(songs, true),
    },
    {
      icon: <ListPlusIcon size={17} weight="light" />,
      text: "Add to queue",
      run: () => addAll(songs, false),
    },
    ...(one && !isFile(song)
      ? [
          {
            icon: <BroadcastIcon size={17} weight="light" />,
            text: "More songs like this one",
            run: () => {
              player.radio(song);
              toast(`Songs like ${song.title} come next`);
            },
          },
        ]
      : []),
    "gap",
    {
      icon: <PlaylistIcon size={17} weight="light" />,
      text: "Add to playlist",
      more: () => targets(songs),
    },
    {
      icon: <HeartIcon size={17} weight={loved ? "fill" : "light"} />,
      text: loved ? "Remove from liked songs" : one ? "Like" : "Like all",
      run: () => (one && !loved ? player.like(song.id, song) : likeAll(songs)),
    },
    {
      icon:
        one && isFile(song) ? (
          <PencilSimpleIcon size={17} weight="light" />
        ) : (
          <TagIcon size={17} weight="light" />
        ),
      text: one && isFile(song) ? "Edit, cover and tags" : "Tags",
      run: () => useUi.getState().set({ keeping: { songs } }),
    },
    ...(one
      ? ([
          "gap",
          {
            icon: <VinylRecordIcon size={17} weight="light" />,
            text: "Go to album",
            off: !song.album.title,
            run: () => go({ at: "album", id: song.album.id }),
          },
          {
            icon: <UserIcon size={17} weight="light" />,
            text: `Go to ${artist?.name ?? "the artist"}`,
            run: () => artist && go({ at: "artist", id: artist.id }),
          },
        ] as MenuEntry[])
      : []),
    ...(one &&
    useUi.getState().web &&
    !["file", "youtube", "soundcloud"].includes(sourceOf(song.id))
      ? [
          {
            icon: <ArrowsClockwiseIcon size={17} weight="light" />,
            text: "Play from another place",
            run: () => useUi.getState().set({ choosing: song }),
          },
        ]
      : []),
    ...(link
      ? [
          {
            icon: <LinkSimpleIcon size={17} weight="light" />,
            text: "Copy link",
            run: () => {
              navigator.clipboard.writeText(link).then(
                () => toast(`The link to ${song.title} is copied`),
                () => toast("Copying did not work"),
              );
            },
          },
        ]
      : []),
    ...(one
      ? [
          {
            icon: <InfoIcon size={17} weight="light" />,
            text: "Details",
            run: () => useUi.getState().set({ details: song }),
          },
        ]
      : []),
    ...(one && isFile(song)
      ? [
          {
            icon: <FolderOpenIcon size={17} weight="light" />,
            text: "Show in folder",
            run: () =>
              void invoke("own_show", { id: song.id }).catch(() =>
                toast("This file is not where it was"),
              ),
          },
        ]
      : []),
    ...(more.length ? (["gap", ...more] as MenuEntry[]) : []),
  ];
}
