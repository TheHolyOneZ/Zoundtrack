import {
  ArrowSquareOutIcon,
  ArrowsMergeIcon,
  CopyIcon,
  ExportIcon,
  FolderIcon,
  FolderMinusIcon,
  FolderPlusIcon,
  LinkSimpleIcon,
  ListPlusIcon,
  PencilSimpleIcon,
  PlayIcon,
  PlaylistIcon,
  PushPinIcon,
  PushPinSlashIcon,
  QueueIcon,
  ShuffleIcon,
  TrashIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { catalog, remembered } from "@/lib/catalog";
import type { Load } from "@/lib/drag";
import { giveList } from "@/lib/hub";
import { go, useNav } from "@/lib/nav";
import { putInFolder, useOwn } from "@/lib/own";
import { usePlayer } from "@/lib/player";
import {
  copyHere,
  dropHere,
  dropThere,
  mergeLists,
  rename,
  routeOf,
  type Shelf,
  setPin,
  songsIn,
} from "@/lib/shelf";
import type { AlbumCard, ArtistCard, Library, Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { giveMenu } from "./Hub";
import { addAll, type Some, targets, withSome } from "./songMenu";
import type { MenuEntry } from "./ui";

const icon = (Shape: typeof PlayIcon) => <Shape size={17} weight="light" />;

export const cardMenu = (get: Some, open?: () => void): MenuEntry[] => [
  {
    icon: icon(PlayIcon),
    text: "Play",
    run: () => withSome(get, (songs) => usePlayer.getState().play(songs, 0, false)),
  },
  {
    icon: icon(ShuffleIcon),
    text: "Shuffle",
    run: () =>
      withSome(get, (songs) =>
        usePlayer.getState().play(songs, Math.floor(Math.random() * songs.length), true),
      ),
  },
  {
    icon: icon(QueueIcon),
    text: "Play next",
    run: () => withSome(get, (songs) => addAll(songs, true)),
  },
  {
    icon: icon(ListPlusIcon),
    text: "Add to queue",
    run: () => withSome(get, (songs) => addAll(songs, false)),
  },
  "gap",
  { icon: icon(PlaylistIcon), text: "Add all to playlist", more: () => targets(get) },
  ...(open ? [{ icon: icon(ArrowSquareOutIcon), text: "Open", run: open }] : []),
];

const copyLink = (link: string): MenuEntry => ({
  icon: icon(LinkSimpleIcon),
  text: "Copy link",
  run: () =>
    void navigator.clipboard.writeText(link).then(
      () => toast("The link is copied"),
      () => toast("Copying did not work"),
    ),
});

export function albumMenu(album: AlbumCard): MenuEntry[] {
  const [artist] = album.artists;
  const web = album.id.match(/^spotify:album:(\w+)$/)?.[1];
  return [
    ...cardMenu(
      () => catalog.album(album.id).then((a) => a.songs),
      () => go({ at: "album", id: album.id }),
    ),
    ...(artist
      ? [
          {
            icon: icon(UserIcon),
            text: `Go to ${artist.name}`,
            run: () => go({ at: "artist", id: artist.id }),
          },
        ]
      : []),
    ...(web ? [copyLink(`https://open.spotify.com/album/${web}`)] : []),
  ];
}

export function artistMenu(artist: ArtistCard): MenuEntry[] {
  return cardMenu(
    () => catalog.artist(artist.id).then((a) => a.popular),
    () => go({ at: "artist", id: artist.id }),
  );
}

const folders = () => [...new Set(Object.values(useOwn.getState().folders))].sort();
const askFolder = (ids: string[], title: string) =>
  useUi.getState().set({
    prompt: {
      title: `New folder for ${title}`,
      placeholder: "Name of the folder",
      known: folders(),
      yes: "Move it there",
      run: (name) => putInFolder(ids, name),
    },
  });

export const askDrop = ({ id, title, mine }: { id: string; title: string; mine: boolean }) =>
  useUi.getState().set({
    prompt: {
      title: mine ? `Delete ${title}?` : `Take ${title} out of your library?`,
      about: mine
        ? "It goes from your Spotify account too. You can get it back on spotify.com for 90 days."
        : "It stays where it is for everybody else.",
      yes: mine ? "Delete playlist" : "Take it out",
      run: async () => {
        const { trail, here } = useNav.getState();
        const open = trail[here];
        if ((await dropThere(id, mine)) && open.at === "playlist" && open.id === id)
          useNav.getState().replace({ at: "library", id: "playlists" });
      },
    },
  });

export function shelfMenu(list: Shelf): MenuEntry[] {
  const get = () => songsIn(list.id);
  const web = list.id.match(/^spotify:playlist:(\w+)$/)?.[1];
  const others = folders().filter((f) => f !== list.folder);
  return [
    ...cardMenu(get, () => go(routeOf(list))),
    ...(list.mine
      ? [
          {
            icon: icon(PencilSimpleIcon),
            text: "Rename",
            run: () =>
              useUi.getState().set({
                prompt: {
                  title: "Rename the playlist",
                  value: list.title,
                  yes: "Rename",
                  run: (title) => rename(list.id, title),
                },
              }),
          } as MenuEntry,
        ]
      : []),
    {
      icon: icon(list.pinned ? PushPinSlashIcon : PushPinIcon),
      text: list.pinned ? "Do not pin any more" : "Pin to the front",
      run: () => setPin(list.id, !list.pinned),
    },
    {
      icon: icon(CopyIcon),
      text: list.here ? "Duplicate" : "Copy to this computer",
      run: () => void copyHere(list.id),
    },
    {
      icon: icon(ArrowsMergeIcon),
      text: "Merge with",
      more: () => {
        const { lists } = useOwn.getState();
        const cards = (remembered("library") as Library | undefined)?.playlists ?? [];
        return [...lists, ...cards]
          .filter((l) => l.id !== list.id)
          .slice(0, 14)
          .map((l) => ({
            icon: icon(PlaylistIcon),
            text: l.title,
            run: () => void mergeLists([list.id, l.id], `${list.title} + ${l.title}`),
          }));
      },
    },
    {
      icon: icon(FolderIcon),
      text: "Folder",
      more: () => [
        ...(list.folder
          ? ([
              {
                icon: icon(FolderMinusIcon),
                text: `Out of ${list.folder}`,
                run: () => putInFolder([list.id], ""),
              },
              "gap",
            ] as MenuEntry[])
          : []),
        ...others.map((name) => ({
          icon: icon(FolderIcon),
          text: name,
          run: () => putInFolder([list.id], name),
        })),
        ...(others.length ? (["gap"] as MenuEntry[]) : []),
        {
          icon: icon(FolderPlusIcon),
          text: "New folder",
          run: () => askFolder([list.id], list.title),
        },
      ],
    },
    {
      icon: icon(ExportIcon),
      text: "Give away",
      more: () => giveMenu((way) => withSome(get, (songs) => void giveList(list, songs, way))),
    },
    ...(web ? [copyLink(`https://open.spotify.com/playlist/${web}`)] : []),
    "gap",
    {
      icon: icon(TrashIcon),
      text: list.mine ? "Delete" : "Take out of the library",
      run: () => (list.here ? dropHere(list.id) : askDrop(list)),
    },
  ];
}

export const carry = (
  title: string,
  cover: string | null,
  get: () => Promise<Song[]>,
  from?: string,
  many?: number,
): Load => ({ songs: get, title, covers: [cover], from, count: many });
export const carryShelf = (list: Shelf): Load => ({
  songs: list.songs ?? (() => songsIn(list.id)),
  title: list.title,
  covers: list.songs?.length
    ? [...new Set(list.songs.map((s) => s.album.cover))].slice(0, 3)
    : [list.cover],
  count: list.count,
  from: list.id,
});
