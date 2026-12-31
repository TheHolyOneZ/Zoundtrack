import { useMemo } from "react";
import { hasLibrary, useAccount } from "./account";
import { catalog } from "./catalog";
import { type Loaded, useLoad } from "./hooks";
import { useOwn } from "./own";
import type { Song } from "./types";

export function useLiked(): Loaded<Song[]> {
  const loaded = useLoad("liked", catalog.liked);
  const inside = useAccount((s) => hasLibrary(s.is));
  const songs = useOwn((s) => s.songs);
  const liked = useOwn((s) => s.liked);
  const known = useOwn((s) => s.known);
  return useMemo(() => {
    const own = [...songs, ...Object.values(known)].flatMap((s) =>
      liked[s.id] ? { ...s, addedAt: liked[s.id] } : [],
    );
    if (!inside) return { is: "ready", data: own.sort((a, b) => b.addedAt - a.addedAt) };
    if (!own.length || loaded.is !== "ready") return loaded;
    const all = [...loaded.data, ...own].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
    return { is: "ready", data: all };
  }, [loaded, songs, known, liked, inside]);
}
