import { SpeakerHighIcon, SpeakerXIcon } from "@phosphor-icons/react";
import { HubButton } from "@/components/Hub";
import { HomeMark } from "@/components/Mark";
import { useMarks } from "@/components/PlayerBar";
import { Segments, Ticker } from "@/components/Segments";
import { SidePane } from "@/components/SidePane";
import { Spectrum } from "@/components/Spectrum";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { Slide } from "@/components/ui";
import { time } from "@/lib/format";
import { names } from "@/lib/names";
import { onPosition, useCurrent, usePlayer } from "@/lib/player";
import { Main, Nav, Step, usePlace } from "./kit";
import { Above, type FrameProps, Like, Tools } from "./parts";

function Unit() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const volume = usePlayer((s) => (s.muted ? 0 : s.volume));
  const queue = usePlayer((s) => s.queue);
  const { seek, setVolume, mute } = usePlayer.getState();
  return (
    <section className="amp-unit" aria-label="Player">
      <header data-tauri-drag-region>
        <HomeMark size={13} />
        <b>Zoundtrack</b>
      </header>
      <div className="amp-lcd">
        <div className="amp-time">
          <i data-on={playing || undefined} />
          <Segments />
        </div>
        <Spectrum className="amp-spectrum" width={0.72} slow />
        <div className="amp-text amp-ticker">
          <Ticker key={song?.id}>
            {song ? `${names(song.artists)} - ${song.title}   ` : "Pick something to play"}
          </Ticker>
          <span>
            {song
              ? `${queue.at + 1} of ${queue.songs.length}, ${time(song.seconds)}`
              : "Nothing in the queue"}
          </span>
        </div>
      </div>
      <Slide
        label="Position"
        max={song?.seconds ?? 0}
        step={5}
        say={time}
        follow={onPosition}
        marks={useMarks()}
        onChange={seek}
      />
      <div className="amp-keys">
        <Step way="previous" size={15} />
        <Main size={15} />
        <Step way="next" size={15} />
        <span className="amp-loud">
          <button type="button" aria-label={volume ? "Mute" : "Sound on"} onClick={mute}>
            {volume ? <SpeakerHighIcon size={16} /> : <SpeakerXIcon size={16} />}
          </button>
          <Slide
            label="Volume"
            value={volume}
            say={(v) => `${Math.round(v * 100)} %`}
            live
            onChange={setVolume}
          />
        </span>
      </div>
      <div className="amp-small">
        <Like size={18} />
        <Tools without={["volume"]} />
      </div>
    </section>
  );
}

export function AmpFrame({ children }: FrameProps) {
  const place = usePlace();
  return (
    <div className="frame amp">
      <div className="amp-left">
        <Unit />
        <SidePane />
      </div>
      <div className="amp-window">
        <header data-tauri-drag-region>
          <b>{place?.name ?? "Zoundtrack"}</b>
          <WindowKeys />
        </header>
        <div className="amp-menu">
          <Nav />
          <Ways />
          <SearchButton text="Search" />
          <HubButton />
        </div>
        <div className="sheet">
          {children}
          <Above />
        </div>
      </div>
      <Edges />
    </div>
  );
}
