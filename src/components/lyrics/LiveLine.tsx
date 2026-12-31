import { useLyrics, versesOf } from "@/lib/lyrics";
import { usePlayer } from "@/lib/player";
import type { Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { useNow } from "./Flow";

export function LiveLine({ song }: { song: Song }) {
  const loaded = useLyrics(song);
  const verses = versesOf(loaded.is === "ready" ? loaded.data : null, song);
  const now = useNow(verses, song.id);
  const playing = usePlayer((s) => s.playing);
  const verse = verses[now];
  if (!playing || !verse || verse.gap) return null;
  return (
    <button
      type="button"
      key={now}
      className="stage-line"
      dir="auto"
      aria-label="Open the lyrics"
      onClick={() => useUi.getState().set({ stage: true })}
    >
      {verse.text}
    </button>
  );
}
