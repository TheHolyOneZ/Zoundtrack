import { SpeakerHighIcon, SpeakerXIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useLouder } from "@/lib/louder";
import { usePlayer } from "@/lib/player";

export function Loudness() {
  const volume = usePlayer((s) => (s.muted ? 0 : s.volume));
  const turned = useLouder((s) => s.turned);
  const before = useRef(turned);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (before.current === turned) return;
    before.current = turned;
    setOn(true);
    const timer = setTimeout(() => setOn(false), 900);
    return () => clearTimeout(timer);
  }, [turned]);
  const Shape = volume ? SpeakerHighIcon : SpeakerXIcon;
  return (
    <div className="loudness" data-on={on || undefined} aria-hidden="true">
      <Shape size={19} />
      <i>
        <b style={{ transform: `scaleX(${volume})` }} />
      </i>
      <span>{Math.round(volume * 100)}</span>
    </div>
  );
}
