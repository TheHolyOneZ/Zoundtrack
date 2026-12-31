import {
  BroadcastIcon,
  DotsThreeIcon,
  GameControllerIcon,
  GaugeIcon,
  type Icon,
  MoonIcon,
  PaintBrushIcon,
  PictureInPictureIcon,
  RepeatIcon,
  TextTIcon,
} from "@phosphor-icons/react";
import { Popover } from "radix-ui";
import { type ReactNode, useEffect, useState } from "react";
import { useKeysFor } from "@/lib/actions";
import { count, time } from "@/lib/format";
import { printed } from "@/lib/global-key";
import { pressLoop, useLoop } from "@/lib/loop";
import { canOverlay, showOverlay, useOverlay } from "@/lib/overlay";
import { useCurrent, usePlayer, voiceOf } from "@/lib/player";
import { type Sleep, setSleep, useSleep } from "@/lib/sleep";
import { sourceOf } from "@/lib/sources";
import { toast, useUi } from "@/lib/ui";
import { openFloatLook } from "@/lib/words";
import { IconButton } from "./ui";

const TIMES: [Sleep, string][] = [
  [15, "15"],
  [30, "30"],
  [45, "45"],
  [60, "60"],
  ["song", "This song"],
];

function useMinutesLeft() {
  const until = useSleep((s) => s.until);
  const [, again] = useState(0);
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => again((n) => n + 1), 10_000);
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(1, Math.ceil((until - Date.now()) / 60_000));
}

function SleepTimer() {
  const choice = useSleep((s) => s.choice);
  const left = useMinutesLeft();
  return (
    <div className="sleep">
      <p>
        <MoonIcon size={17} weight={choice ? "fill" : "light"} />
        <span>
          {choice === null
            ? "Sleep timer, in minutes"
            : choice === "song"
              ? "Stops after this song"
              : `Stops in ${count(left, "minute")}`}
        </span>
        {choice !== null && (
          <button type="button" className="link" onClick={() => setSleep(null)}>
            Turn off
          </button>
        )}
      </p>
      <div>
        {TIMES.map(([time, text]) => (
          <button
            key={text}
            type="button"
            aria-pressed={choice === time}
            aria-label={time === "song" ? "After this song" : `${time} minutes`}
            onClick={() => setSleep(choice === time ? null : time)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
function Again() {
  const song = useCurrent();
  const { song: of, from, to } = useLoop();
  const on = !!song && of === song.id;
  return (
    <div className="sleep">
      <p>
        <RepeatIcon size={17} weight={on ? "fill" : "light"} />
        <span>
          {!on
            ? "Repeat a part"
            : to === null
              ? `From ${time(from)} to…`
              : `${time(from)} to ${time(to)}, again and again`}
        </span>
        <button type="button" className="link" disabled={!song} onClick={pressLoop}>
          {!on ? "Begin here" : to === null ? "End here" : "Stop"}
        </button>
      </p>
    </div>
  );
}

function Speed() {
  const speed = useUi((s) => s.speed);
  const song = useCurrent();
  const can =
    song && ["file", "web"].includes(voiceOf(song) ?? "") && sourceOf(song.id) !== "soundcloud";
  if (!can) return null;
  return (
    <div className="sleep speed">
      <p>
        <GaugeIcon size={17} weight={speed === 1 ? "light" : "fill"} />
        <span>Speed</span>
      </p>
      <div>
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            aria-label={`${s} times as fast`}
            onClick={() => useUi.setState({ speed: s })}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function Entry({
  icon: Shape,
  text,
  keys,
  off,
  run,
}: {
  icon: Icon;
  text: ReactNode;
  keys?: string;
  off?: boolean;
  run: () => void;
}) {
  return (
    <Popover.Close asChild>
      <button type="button" className="menu-item" disabled={off} onClick={run}>
        <Shape size={17} weight="light" />
        <span>{text}</span>
        {keys && <kbd className="kbd">{keys}</kbd>}
      </button>
    </Popover.Close>
  );
}

export function Extras() {
  const small = useKeysFor("mini");
  const song = useCurrent();
  const asleep = useSleep((s) => s.choice !== null);
  const words = useUi((s) => s.words);
  const [open, setOpen] = useState(false);
  const overlay = useOverlay((s) => s.key);
  const wanted = useUi((s) => s.overlayKeys);
  const overKeys =
    overlay.is === "ready" ? (overlay.keys?.split("+") ?? printed(wanted)).join(" ") : undefined;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <span className="extras" data-tool="more">
          <IconButton
            label={asleep ? "Sleep timer is on" : "More"}
            on={open || asleep}
            onClick={() => setOpen(!open)}
          >
            {asleep ? (
              <MoonIcon size={19} weight="fill" />
            ) : (
              <DotsThreeIcon size={21} weight="bold" />
            )}
          </IconButton>
        </span>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          className="menu extras-menu glass-live"
          side="top"
          align="end"
          sideOffset={14}
          collisionPadding={14}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Entry
            icon={BroadcastIcon}
            text="More songs like this one"
            off={!song}
            run={() => {
              if (!song) return;
              usePlayer.getState().radio(song);
              toast(`Songs like ${song.title} come next`);
            }}
          />
          <Entry
            icon={PictureInPictureIcon}
            text="Small player"
            keys={small}
            run={() => useUi.getState().set({ mini: true })}
          />
          <Entry
            icon={TextTIcon}
            text={words ? "Close the lyrics on the desktop" : "Lyrics on the desktop"}
            run={() => useUi.getState().set({ words: !words })}
          />
          {words && <Entry icon={PaintBrushIcon} text="Change their look" run={openFloatLook} />}
          {canOverlay && (
            <Entry
              icon={GameControllerIcon}
              text="Overlay for games"
              keys={overKeys}
              run={showOverlay}
            />
          )}
          <div className="menu-gap" />
          <Again />
          <Speed />
          <SleepTimer />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
