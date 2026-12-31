import {
  ArrowsOutCardinalIcon,
  HandPointingIcon,
  MinusIcon,
  PaintBrushIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SkipBackIcon,
  SkipForwardIcon,
  XIcon,
} from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Float } from "@/components/lyrics/Float";
import { onLeave } from "@/lib/hand";
import { useOffsets } from "@/lib/lyrics";
import { usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { inApp } from "@/lib/window";
import type { Said, Told } from "@/lib/words";

const say = (message: Said) => {
  if (inApp) invoke("words_say", { message }).catch(() => {});
};

function Key({
  label,
  on,
  run,
  children,
}: {
  label: string;
  on?: boolean;
  run?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      data-tauri-drag-region={run ? undefined : true}
      onClick={run}
    >
      {children}
    </button>
  );
}

function Bar({ told, open, onOpen }: { told: Told; open: boolean; onOpen: (on: boolean) => void }) {
  const { playing, through } = told;
  const timer = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onLeave(() => {
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => onOpen(false), 420);
      }),
    [onOpen],
  );
  const stay = () => {
    clearTimeout(timer.current);
    onOpen(true);
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!inApp || !el) return;
    const tell = () => {
      const { x, y, width, height } = el.getBoundingClientRect();
      invoke("words_hold", { part: through ? { x, y, width, height } : null });
    };
    tell();
    addEventListener("resize", tell);
    return () => removeEventListener("resize", tell);
  }, [open, through, told.high]);
  return (
    <div
      ref={box}
      className="float-bar"
      data-open={open || undefined}
      onPointerEnter={stay}
      onPointerMove={stay}
    >
      <i className="float-grip" aria-hidden="true" />
      <div className="float-keys" inert={!open}>
        <Key label="Hold to move">
          <ArrowsOutCardinalIcon size={16} />
        </Key>
        <i />
        <Key label="Previous" run={() => say({ say: "previous" })}>
          <SkipBackIcon size={15} weight="fill" />
        </Key>
        <Key label={playing ? "Pause" : "Play"} run={() => say({ say: "toggle" })}>
          {playing ? <PauseIcon size={16} weight="fill" /> : <PlayIcon size={16} weight="fill" />}
        </Key>
        <Key label="Next" run={() => say({ say: "next" })}>
          <SkipForwardIcon size={15} weight="fill" />
        </Key>
        <i />
        <Key label="Smaller" run={() => say({ say: "size", by: -4 })}>
          <MinusIcon size={15} />
        </Key>
        <Key label="Larger" run={() => say({ say: "size", by: 4 })}>
          <PlusIcon size={15} />
        </Key>
        <Key label="Change the look" run={() => say({ say: "look" })}>
          <PaintBrushIcon size={16} />
        </Key>
        <i />
        <Key
          label={through ? "Clicks go through the words" : "The words can be grabbed"}
          on={!through}
          run={() => say({ say: "through", on: !through })}
        >
          <HandPointingIcon size={16} />
        </Key>
        <Key label="Close" run={() => say({ say: "close" })}>
          <XIcon size={15} />
        </Key>
      </div>
    </div>
  );
}

export function WordsWindow() {
  const [told, setTold] = useState<Told | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    useUi.setState({ goOn: false });
    const take = (t: Told) => {
      const late = t.playing ? Math.max(0, Date.now() - t.sent) / 1000 : 0;
      usePlayer.setState({
        queue: { songs: t.song ? [t.song] : [], at: 0, original: null },
        playing: t.playing,
        base: t.at + late,
        since: performance.now() / 1000,
      });
      useOffsets.setState(t.song ? { [t.song.id]: t.offset } : {}, true);
      setTold(t);
    };
    if (!inApp) return;
    const heard = listen<Told>("tell", (e) => take(e.payload));
    heard.then(() => invoke("words_ready"));
    return () => {
      heard.then((off) => off());
    };
  }, []);
  if (!told) return null;
  const { song, lyrics, playing, accent, size, look, through } = told;
  return (
    <main
      className="float"
      data-through={through || undefined}
      data-open={open || undefined}
      data-paused={!playing || undefined}
      data-hide={look.hide || undefined}
      data-tauri-drag-region={through ? undefined : true}
      onPointerEnter={through ? undefined : () => setOpen(true)}
    >
      {song && <Float song={song} lyrics={lyrics} look={look} size={size} accent={accent} />}
      <Bar told={told} open={open} onOpen={setOpen} />
    </main>
  );
}
