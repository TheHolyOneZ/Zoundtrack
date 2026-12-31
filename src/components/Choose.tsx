import { CheckIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { time } from "@/lib/format";
import { choose, findAll, findSongs, type Raw, toRaw, webPlaces } from "@/lib/match";
import { names } from "@/lib/names";
import { useOwn } from "@/lib/own";
import { usePlayer } from "@/lib/player";
import type { Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { nameOf } from "@/lib/web";
import { Cover } from "./Cover";
import { IconButton } from "./ui";

export function Choose({ song }: { song: Song }) {
  const words = `${names(song.artists)} ${song.title}`;
  const [text, setText] = useState(words);
  const [found, setFound] = useState<Raw[] | null>(null);
  const now = useOwn((s) => s.matches[song.id]);
  const close = () => useUi.getState().set({ choosing: null });
  useEffect(() => {
    let live = true;
    setFound(null);
    const ask = async () => {
      const looked = Promise.all(
        webPlaces().map((p) => findSongs(p, text).then((all) => all.slice(0, 8).map(toRaw))),
      ).then((all) => all.flat());
      const best = text === words ? await findAll(song).catch(() => []) : [];
      const all = [...best.map((m) => m.song), ...(await looked)];
      if (live) setFound(all.filter((s, i) => all.findIndex((x) => x.id === s.id) === i));
    };
    const timer = setTimeout(
      () => ask().catch(() => live && setFound([])),
      text === words ? 0 : 400,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, words, song]);
  const take = (raw: Raw) => {
    choose(song, raw);
    close();
    const { queue, play } = usePlayer.getState();
    toast(`${song.title} plays from this one now`);
    if (queue.songs[queue.at]?.id === song.id) usePlayer.getState().jump(queue.at);
    else play([song]);
  };
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content className="search choose glass-live" aria-describedby={undefined}>
            <Dialog.Title className="sr-only">Play {song.title} from</Dialog.Title>
            <label className="search-field">
              <MagnifyingGlassIcon size={20} weight="light" />
              <input
                aria-label="What to look for"
                value={text}
                spellCheck={false}
                onChange={(e) => setText(e.target.value)}
              />
              <IconButton size="sm" label="Close" tip="bottom" onClick={close}>
                <XIcon size={16} />
              </IconButton>
            </label>
            <p className="choose-say">
              Pick the right one for “{song.title}”, {time(song.seconds)}. It is remembered.
            </p>
            <div className="search-list">
              {found === null &&
                [62, 48, 70, 55].map((w) => (
                  <div key={w} className="hit">
                    <span className="bone size-8" />
                    <span className="bone h-3" style={{ width: `${w}%` }} />
                  </div>
                ))}
              {found?.length === 0 && (
                <p className="search-none">Nothing found. Try other words, or only the title.</p>
              )}
              {found?.map((raw) => (
                <button key={raw.id} type="button" className="hit" onClick={() => take(raw)}>
                  <Cover src={raw.cover} size={32} />
                  <b>{raw.title}</b>
                  <small>{raw.artists.join(", ")}</small>
                  <em>
                    {nameOf(raw.id)}, {time(raw.seconds)}
                  </em>
                  {now?.id === raw.id && <CheckIcon size={16} />}
                </button>
              ))}
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
