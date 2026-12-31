import { DotsSixVerticalIcon } from "@phosphor-icons/react";
import { Reorder } from "motion/react";
import { Button, Toggle } from "@/components/ui";
import { useNav } from "@/lib/nav";
import { useSound } from "@/lib/sound";
import { type Place, useUi } from "@/lib/ui";

const NAME: Record<Place, string> = {
  spotify: "Spotify",
  youtube: "YouTube Music",
  soundcloud: "SoundCloud",
};
const ALL: Place[] = ["spotify", "youtube", "soundcloud"];

export function Sources() {
  const { places, web } = useUi();
  const ready = useSound((s) => s.state.phase.is === "ready");
  const on = (p: Place) => places.includes(p) && (p === "spotify" || !!web);
  const all = [...places, ...ALL.filter((p) => !places.includes(p))];
  const flip = (place: Place, yes: boolean) => {
    const next = yes ? [...new Set([...places, place])] : places.filter((p) => p !== place);
    const any = next.some((p) => p !== "spotify");
    const start = !web && yes && place !== "spotify";
    useUi.setState({
      places: start ? [...places.filter((p) => p === "spotify"), place] : next,
      web: start ? true : web === null && any ? web : any && !!web,
    });
  };
  const say: Record<Place, string> = {
    spotify: ready
      ? "Soloist plays in Spotify's own quality"
      : "Needs Premium, Soloist and your phone once",
    youtube: "Finds nearly everything. Plays in YouTube's own player, with its ads",
    soundcloud: "Good for remixes and small artists. Plays in SoundCloud's own player",
  };
  return (
    <>
      <p className="sources-say">
        A song plays from the first place that has it, whatever playlist it is in. Drag them into
        your order. Your own files always play from this computer.
      </p>
      <Reorder.Group
        axis="y"
        className="sources"
        values={all}
        onReorder={(next) => useUi.setState({ places: next.filter((p) => places.includes(p)) })}
      >
        {all.map((place) => (
          <Reorder.Item
            key={place}
            value={place}
            className="set"
            data-off={!on(place) || undefined}
            transition={{ type: "spring", duration: 0.32, bounce: 0.1 }}
          >
            <DotsSixVerticalIcon size={18} className="sources-grip" />
            <span>
              <b>{NAME[place]}</b>
              <small>{say[place]}</small>
            </span>
            {place === "spotify" && !ready ? (
              <Button onClick={() => useNav.getState().go({ at: "setup" })}>Set up</Button>
            ) : (
              <Toggle
                label={`Play from ${NAME[place]}`}
                on={on(place)}
                onChange={(yes) => flip(place, yes)}
              />
            )}
          </Reorder.Item>
        ))}
      </Reorder.Group>
      <p className="sources-say">
        YouTube and SoundCloud do not want their players inside of apps like this one, so using them
        is your own risk. Zoundtrack keeps their players visible and never touches their ads.
      </p>
    </>
  );
}
