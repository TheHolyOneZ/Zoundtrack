import { catalog } from "./catalog";
import { usePlayer } from "./player";
import type { Song } from "./types";
import { toast } from "./ui";

const start = (songs: Promise<Song[]>, shuffle?: boolean) =>
  songs
    .then((list) => usePlayer.getState().play(list, 0, shuffle))
    .catch(() => toast("This could not be loaded. Check your connection."));

export const playCard = {
  album: (id: string) =>
    start(
      catalog.album(id).then((a) => a.songs),
      false,
    ),
  playlist: (id: string) =>
    start(id === "liked" ? catalog.liked() : catalog.playlist(id).then((p) => p.songs)),
};
