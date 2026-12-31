import { CheckIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { Popover } from "radix-ui";
import { useCallback, useEffect, useState } from "react";
import { remember } from "@/lib/catalog";
import { demoMode } from "@/lib/flags";
import { time } from "@/lib/format";
import { names } from "@/lib/names";
import { isFile } from "@/lib/own";
import type { Lyrics, Song } from "@/lib/types";
import { toast } from "@/lib/ui";

interface Other {
  id: number;
  title: string;
  artist: string;
  album: string;
  seconds: number;
  timing: Lyrics["timing"];
}
const TIMING = { words: "every word", lines: "every line", none: "no timing" };
const INVENTED: Other[] = [
  {
    id: 1,
    title: "Night Ferry",
    artist: "Odd Harbour",
    album: "Night Ferry",
    seconds: 305,
    timing: "words",
  },
  {
    id: 2,
    title: "Night Ferry (Live)",
    artist: "Odd Harbour",
    album: "Harbour Tapes",
    seconds: 322,
    timing: "lines",
  },
  {
    id: 3,
    title: "Night Ferry",
    artist: "Odd Harbour",
    album: "Radio Edit",
    seconds: 214,
    timing: "none",
  },
];

export function Others({
  song,
  source,
  open,
  onOpen,
}: {
  song: Song;
  source: string;
  open: boolean;
  onOpen: (on: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [all, setAll] = useState<Other[] | null>(null);
  const [failed, setFailed] = useState(false);
  const look = useCallback(
    (words: string) => {
      setAll(null);
      setFailed(false);
      const found = demoMode
        ? Promise.resolve(INVENTED)
        : invoke<Other[]>("lyrics_others", { text: words, seconds: song.seconds });
      found.then(setAll, () => setFailed(true));
    },
    [song.seconds],
  );
  useEffect(() => {
    if (!open) return;
    const words = `${song.title.replace(/[([].*?[)\]]/g, "").trim()} ${song.artists[0]?.name ?? ""}`;
    setText(words);
    look(words);
  }, [open, song, look]);
  const take = (id: number | null) => {
    if (demoMode) return onOpen(false);
    invoke<Lyrics | null>("lyrics_take", { song: song.id, id })
      .then((lyrics) => {
        if (!lyrics) return toast("Spotify has no lyrics for this song");
        remember(`lyrics ${song.id}`, lyrics);
        onOpen(false);
        toast("These lyrics stay with this song now");
      })
      .catch(() => toast("They could not be loaded. Check your connection."));
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Popover.Trigger asChild>
        <button type="button" className="notch-key" aria-label="Find other lyrics">
          <MagnifyingGlassIcon size={16} />
          {source}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={document.querySelector<HTMLElement>(".stage")}>
        <Popover.Content className="look others" sideOffset={10} collisionPadding={16}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              look(text);
            }}
          >
            <label className="field-line">
              <MagnifyingGlassIcon size={16} />
              <input
                aria-label="Find lyrics"
                value={text}
                spellCheck={false}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          </form>
          <div className="others-all">
            {failed && <p>LRCLIB does not answer. Check your connection.</p>}
            {!failed && !all && <p>Looking for other versions</p>}
            {all?.length === 0 && <p>Nothing under these words. Try only the title.</p>}
            {all?.map((o) => (
              <button key={o.id} type="button" onClick={() => take(o.id)}>
                <span>
                  <b>{o.title}</b>
                  <small>{[o.artist, o.album].filter(Boolean).join(", ")}</small>
                </span>
                <em data-timing={o.timing}>{TIMING[o.timing]}</em>
                <time data-near={Math.abs(o.seconds - song.seconds) < 3 || undefined}>
                  {Math.abs(o.seconds - song.seconds) < 3 && <CheckIcon size={12} weight="bold" />}
                  {time(o.seconds)}
                </time>
              </button>
            ))}
          </div>
          {!isFile(song) && (
            <button type="button" className="others-own" onClick={() => take(null)}>
              Take Spotify's own instead
            </button>
          )}
          <span className="sr-only">{names(song.artists)}</span>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
