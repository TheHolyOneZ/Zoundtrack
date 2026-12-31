import {
  MicrophoneStageIcon,
  PictureInPictureIcon,
  QueueIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  TextTIcon,
} from "@phosphor-icons/react";
import { Fragment, type ReactNode } from "react";
import { useShown } from "@/components/arranged";
import { Bulk } from "@/components/Bulk";
import { Equalizer } from "@/components/Equalizer";
import { Extras } from "@/components/Extras";
import { SlidersGlyph } from "@/components/Glyphs";
import { Knob } from "@/components/Knob";
import { Like as Heart } from "@/components/Like";
import { Volume } from "@/components/PlayerBar";
import { IconButton } from "@/components/ui";
import { call } from "@/ext/host";
import { useNamed } from "@/lib/actions";
import { useCurrent, usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";

export interface FrameProps {
  children: ReactNode;
}

export function Above() {
  return useUi((s) => s.equalizer) ? <Equalizer /> : <Bulk />;
}

export function Sheet({ children }: FrameProps) {
  return (
    <div className="sheet">
      {children}
      <Above />
    </div>
  );
}

export function VolumeKnob() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  return (
    <Knob
      label="Volume"
      value={muted ? 0 : volume}
      say={(v) => `${Math.round(v * 100)} %`}
      onChange={usePlayer.getState().setVolume}
    />
  );
}

export function Like({ size = 20 }: { size?: number }) {
  const song = useCurrent();
  return song ? <Heart song={song} size={size} /> : null;
}

function Shuffle() {
  const shuffle = usePlayer((s) => s.shuffle);
  return (
    <IconButton
      data-tool="shuffle"
      data-move="flip"
      label="Shuffle"
      on={shuffle}
      onClick={() => usePlayer.getState().setShuffle(!shuffle)}
    >
      <ShuffleIcon size={19} weight="light" />
    </IconButton>
  );
}
function Again() {
  const repeat = usePlayer((s) => s.repeat);
  const Shape = repeat === "one" ? RepeatOnceIcon : RepeatIcon;
  return (
    <IconButton
      data-tool="repeat"
      data-move="turn"
      label={{ off: "Repeat all", all: "Repeat this song", one: "Repeat off" }[repeat]}
      on={repeat !== "off"}
      onClick={() =>
        usePlayer.getState().setRepeat(({ off: "all", all: "one", one: "off" } as const)[repeat])
      }
    >
      <Shape size={19} weight="light" />
    </IconButton>
  );
}

export function Tools({ without = [] }: { without?: string[] }) {
  const shown = useShown("tools");
  const named = useNamed();
  const side = useUi((s) => s.side);
  const equalizer = useUi((s) => s.equalizer);
  const words = useUi((s) => s.words);
  const { set } = useUi.getState();
  const one = (id: string) => {
    switch (id) {
      case "shuffle":
        return <Shuffle />;
      case "repeat":
        return <Again />;
      case "equalizer":
        return (
          <IconButton
            data-tool="equalizer"
            label={named("Equalizer", "equalizer")}
            on={equalizer}
            onClick={() => set({ equalizer: !equalizer })}
          >
            <SlidersGlyph />
          </IconButton>
        );
      case "lyrics":
        return (
          <IconButton
            data-tool="lyrics"
            data-move="sing"
            label={named("Lyrics", "lyrics")}
            onClick={() => set({ stage: true })}
          >
            <MicrophoneStageIcon size={19} weight="light" />
          </IconButton>
        );
      case "queue":
        return (
          <IconButton
            data-tool="queue"
            data-move="fall"
            label={named("Queue", "queue")}
            on={side === "queue"}
            onClick={() => set({ side: side === "queue" ? null : "queue" })}
          >
            <QueueIcon size={19} weight="light" />
          </IconButton>
        );
      case "mini":
        return (
          <IconButton
            data-tool="mini"
            label={named("Small player", "mini")}
            onClick={() => set({ mini: true })}
          >
            <PictureInPictureIcon size={19} weight="light" />
          </IconButton>
        );
      case "words":
        return (
          <IconButton
            data-tool="words"
            label={words ? "Close the lyrics on the desktop" : "Lyrics on the desktop"}
            on={words}
            onClick={() => set({ words: !words })}
          >
            <TextTIcon size={19} weight="light" />
          </IconButton>
        );
      case "more":
        return <Extras />;
      case "volume":
        return <Volume />;
    }
    const thing = shown.find((t) => t.id === id);
    const [, ext, ...name] = id.split(" ");
    return (
      thing && (
        <IconButton data-tool="ext" label={thing.name} onClick={() => call(ext, name.join(" "))}>
          {thing.icon(19)}
        </IconButton>
      )
    );
  };
  return shown
    .filter((t) => !without.includes(t.id))
    .map((t) => <Fragment key={t.id}>{one(t.id)}</Fragment>);
}
