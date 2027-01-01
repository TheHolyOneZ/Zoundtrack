import { ArrowUpRightIcon, CheckIcon, FolderSimpleIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { account, hasLibrary, useAccount } from "@/lib/account";
import { catalog } from "@/lib/catalog";
import { addFolder, changeFolder, dropFolder, useFolders } from "@/lib/folders";
import { type Person, useFollow } from "@/lib/follow";
import { count } from "@/lib/format";
import { useLoad } from "@/lib/hooks";
import type { WebPlace } from "@/lib/match";
import { showOverlay, useOverlay } from "@/lib/overlay";
import { useOwn } from "@/lib/own";
import { lastOf } from "@/lib/rules";
import { useSound } from "@/lib/sound";
import { autostart, stay, useSystem } from "@/lib/system";
import { useUi } from "@/lib/ui";
import { PICKS, type PickId, pickOf, type Welcome } from "@/lib/welcome";
import { NOTICE } from "@/screens/notice";
import { GetKey, GetSoloist, Listen, Pair } from "@/screens/Setup";
import { THEMES, themeOf } from "@/themes";
import { GlobalKey, useKeyWords } from "../over/GlobalKey";
import { Coming, Find, Pick } from "../People";
import { Toggle } from "../ui";
import { cameIn, Links } from "./Links";
import { Choice, Foot, Go, Quiet, Title, useWay } from "./parts";

type Set = (more: Partial<Welcome>) => void;

export function Hello({
  again,
  onStart,
  onLeave,
}: {
  again: boolean;
  onStart: () => void;
  onLeave: () => void;
}) {
  return (
    <>
      <Title huge>Zoundtrack</Title>
      <p className="welcome-lead">
        All your music in one place. Say what you use, and everything is ready when you walk in.
      </p>
      <div className="welcome-notice">
        {NOTICE.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
      <div className="welcome-foot">
        <Go id="agree" onClick={onStart}>
          {again ? "Go on" : "I have read this and use it at my own risk"}
        </Go>
        {again && <Quiet onClick={onLeave}>Back to my music</Quiet>}
      </div>
    </>
  );
}

export function What({
  picks,
  onPicks,
  onPeek,
}: {
  picks: PickId[];
  onPicks: (picks: PickId[]) => void;
  onPeek: (id: PickId | null) => void;
}) {
  const { next } = useWay();
  return (
    <>
      <Title>What do you listen with?</Title>
      <p className="welcome-lead">Take everything you use. Each one gets a track on your record.</p>
      <div className="welcome-choices">
        {PICKS.map((p) => {
          const on = picks.includes(p.id);
          return (
            <Choice
              key={p.id}
              many
              {...p}
              on={on}
              onPick={() => onPicks(on ? picks.filter((id) => id !== p.id) : [...picks, p.id])}
              onPeek={(here) => onPeek(here ? p.id : null)}
            />
          );
        })}
      </div>
      <Foot>
        <Go onClick={() => next()}>{picks.length ? "Set it up" : "Just look around"}</Go>
      </Foot>
    </>
  );
}

const PREMIUM =
  "Spotify lets only Premium accounts into other players. Without it, your playlists come over another way.";

function useInside() {
  const library = useLoad("library", catalog.library);
  const liked = useLoad("liked", catalog.liked);
  return [
    library.is === "ready" && count(library.data.playlists.length, "playlist"),
    liked.is === "ready" && count(liked.data.length, "liked song"),
  ]
    .filter(Boolean)
    .join(" and ");
}

function LogIn({ onFree }: { onFree: () => void }) {
  const is = useAccount((s) => s.is);
  const [failed, setFailed] = useState(false);
  const { next } = useWay();
  const start = () => {
    setFailed(false);
    account.login().catch(() => setFailed(true));
  };
  if (is === "browser")
    return (
      <>
        <Title>Your browser is open</Title>
        <p className="welcome-lead">Log in there and allow the access. This goes on by itself.</p>
        <p className="wait" role="status">
          <i />
          Waiting for Spotify
        </p>
        <Foot onBack={() => account.cancel()}>
          <Quiet onClick={() => account.cancel()}>Cancel</Quiet>
        </Foot>
      </>
    );
  if (is === "free")
    return (
      <>
        <Title>This account has no Premium</Title>
        <p className="welcome-lead">{PREMIUM}</p>
        <Foot>
          <Go onClick={onFree}>Take the other way</Go>
          <Quiet onClick={start}>Use another account</Quiet>
        </Foot>
      </>
    );
  return (
    <>
      <Title>Log in with Spotify</Title>
      <p className="welcome-lead">
        This brings in your playlists and liked songs. You log in on Spotify's own page, so
        Zoundtrack never sees your password.
      </p>
      {failed && (
        <p className="welcome-wrong" role="alert">
          The login was not finished. Try it again.
        </p>
      )}
      <Foot onBack={onFree}>
        <button type="button" className="welcome-go" data-go="" onClick={start}>
          Open the login
          <ArrowUpRightIcon size={17} weight="bold" />
        </button>
        <Quiet onClick={() => next()}>Later</Quiet>
      </Foot>
      <p className="welcome-small">
        Spotify's page names its own app there. That is right: Zoundtrack uses the same door. The
        key it gets stays in your system's password store.
      </p>
    </>
  );
}

function OwnSound({ onWeb }: { onWeb: () => void }) {
  const { phase, device } = useSound((s) => s.state);
  const { next } = useWay();
  const ready = phase.is === "ready";
  return (
    <>
      <div className="welcome-pane">
        <div className="setup-in" aria-live="polite">
          {phase.is === "impossible" ? (
            <>
              <h2>Not possible on this computer</h2>
              <p>
                Spotify offers its player for Linux, for Windows on Intel and AMD, and for Macs with
                an Apple chip.
              </p>
            </>
          ) : phase.is === "notInstalled" || phase.is === "expired" ? (
            <GetSoloist expired={phase.is === "expired"} />
          ) : phase.is === "noKey" ? (
            <GetKey />
          ) : ready ? (
            <Listen go={() => next(true)} />
          ) : (
            <Pair phase={phase} device={device} />
          )}
        </div>
      </div>
      <Foot onBack={onWeb}>
        {!ready && (
          <>
            <Quiet onClick={onWeb}>Play from YouTube instead</Quiet>
            <Quiet onClick={() => next(true)}>Later</Quiet>
          </>
        )}
      </Foot>
    </>
  );
}

export function Spotify({ now, set }: { now: Welcome; set: Set }) {
  const { is, known } = useAccount();
  const inside = known && hasLibrary(is);
  const { next, back } = useWay();
  const said = useInside();
  const possible = useSound((s) => s.state.phase.is !== "impossible");
  if (now.premium === undefined && !inside)
    return (
      <>
        <Title>Do you pay for Spotify?</Title>
        <p className="welcome-lead">{PREMIUM}</p>
        <div className="welcome-choices" role="radiogroup" aria-label="Spotify">
          <Choice
            name="Yes, I have Premium"
            about="You log in once, in your browser"
            color={pickOf("spotify").color}
            on={false}
            onPick={() => set({ premium: true })}
          />
          <Choice
            name="No, the free one"
            about="You paste links to your playlists. No login"
            color={pickOf("spotify").color}
            on={false}
            onPick={() => set({ premium: false })}
          />
        </div>
        <Foot>
          <Quiet onClick={() => next()}>Leave Spotify out for now</Quiet>
        </Foot>
      </>
    );
  const again = () => set({ premium: undefined, voice: undefined });
  if (now.premium === false)
    return (
      <>
        <Title>Bring your playlists by link</Title>
        <p className="welcome-lead">
          In Spotify, open a playlist, press Share and copy the link. Paste it here, as many as you
          like. They stay up to date by themselves.
        </p>
        <Links
          from="spotify"
          example="https://open.spotify.com/playlist/…"
          file="All of them at once: ask for your data at spotify.com/account/privacy. Spotify sends you a zip within some days."
        />
        <p className="welcome-small">
          The songs play from YouTube Music and SoundCloud, in their own visible players and with
          their ads. Both do not want that inside of an app like this one, so it is your own risk.
        </p>
        <Foot onBack={again}>
          <Go
            onClick={() => {
              set({ voice: "web" });
              next(true);
            }}
          >
            Yes, play them from there
          </Go>
          <Quiet onClick={() => next()}>Not now</Quiet>
        </Foot>
      </>
    );
  if (!inside) return <LogIn onFree={again} />;
  if (now.voice === "spotify") return <OwnSound onWeb={() => set({ voice: undefined })} />;
  return (
    <>
      <Title>Your library is here</Title>
      <p className="welcome-lead">
        {said ? `${said}. ` : ""}Now the sound: where should it come from?
      </p>
      <div className="welcome-choices" role="radiogroup" aria-label="Sound">
        <Choice
          name="YouTube Music and SoundCloud"
          about="Works right now. Their players stay visible, with their ads"
          color={pickOf("youtube").color}
          on={now.voice === "web"}
          onPick={() => {
            set({ voice: "web" });
            next(true);
          }}
        />
        {possible && (
          <Choice
            name="Spotify itself"
            about="The best quality. Needs Spotify's small player, a free key and your phone once"
            color={pickOf("spotify").color}
            on={false}
            onPick={() => set({ voice: "spotify" })}
          />
        )}
      </div>
      <p className="welcome-small">
        YouTube and SoundCloud do not want their players inside of an app like this one. Choosing
        them is your own risk.
      </p>
      <Foot onBack={now.premium ? again : back}>
        <Quiet onClick={() => next(true)}>Decide later</Quiet>
      </Foot>
    </>
  );
}

const WEB: Record<WebPlace, { play: string; about: string; bring: string; yes: string }> = {
  youtube: {
    play: "Play from YouTube Music",
    about:
      "Zoundtrack looks for your songs there and plays them in YouTube's own player, visible and with its ads. YouTube does not want it inside of an app like this one, so it is your own risk.",
    bring: "Bring your YouTube playlists",
    yes: "Yes, play from there",
  },
  soundcloud: {
    play: "Play from SoundCloud",
    about:
      "Zoundtrack looks for your songs there and plays them in SoundCloud's own player, visible and with its ads. SoundCloud does not want it inside of an app like this one, so it is your own risk.",
    bring: "Bring your likes from SoundCloud",
    yes: "Yes, play from there",
  },
};

function Profile({ place }: { place: WebPlace }) {
  const { next } = useWay();
  const linked = useOwn((s) => s.people.find((p) => p.place === place));
  const going = useFollow((s) => s[place]);
  const [person, setPerson] = useState<Person | null>(
    linked
      ? { ...linked, likes: linked.loved.length || null, lists: linked.lists.length || null }
      : null,
  );
  const [started, setStarted] = useState(!!going || !!linked);
  useEffect(() => {
    if (going) setStarted(true);
  }, [going]);
  return (
    <>
      <Title>{WEB[place].bring}</Title>
      <div className="welcome-pane" data-people="">
        {started && person ? (
          <Coming person={person} going={going} onGo={() => next(true)} />
        ) : person ? (
          <Pick key={person.id} person={person} onBack={() => setPerson(null)} />
        ) : (
          <Find place={place} start="" onPick={setPerson} />
        )}
      </div>
      <Foot onBack={person && !started ? () => setPerson(null) : undefined}>
        {!started && <Quiet onClick={() => next(true)}>Go on without a profile</Quiet>}
      </Foot>
    </>
  );
}

export function Web({ place, agreed }: { place: WebPlace; agreed: boolean }) {
  const { next } = useWay();
  const [yes, setYes] = useState(agreed);
  if (yes) return <Profile place={place} />;
  return (
    <>
      <Title>{WEB[place].play}</Title>
      <p className="welcome-lead">{WEB[place].about}</p>
      <Foot>
        <Go onClick={() => setYes(true)}>{WEB[place].yes}</Go>
        <Quiet onClick={() => next()}>Leave it out</Quiet>
      </Foot>
    </>
  );
}

export function Files() {
  const { next } = useWay();
  const watched = useOwn((s) => s.watched);
  const state = useFolders();
  return (
    <>
      <Title>Where is your music?</Title>
      <p className="welcome-lead">
        Pick its folder. New songs in it come in by themselves, and your files are never moved or
        changed.
      </p>
      {watched.length > 0 && (
        <ul className="welcome-folders">
          {watched.map((w) => {
            const { busy, all } = state[w.path] ?? {};
            return (
              <li key={w.path}>
                <FolderSimpleIcon size={26} weight="light" />
                <span title={w.path}>
                  <b>{lastOf(w.path)}</b>
                  <small>
                    {busy || all === undefined ? "Looking for music" : count(all, "song")}
                  </small>
                </span>
                <span className="welcome-lists">
                  Its folders are playlists
                  <Toggle
                    label="Its folders are playlists"
                    on={w.lists}
                    onChange={(lists) => changeFolder(w.path, { lists })}
                  />
                </span>
                <button
                  type="button"
                  className="ibtn"
                  data-size="sm"
                  aria-label={`Do not watch ${lastOf(w.path)}`}
                  onClick={() => dropFolder(w.path)}
                >
                  <XIcon size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Foot>
        {watched.length ? (
          <>
            <Go onClick={() => next(true)}>Go on</Go>
            <Quiet onClick={() => void addFolder()}>Another folder</Quiet>
          </>
        ) : (
          <>
            <Go onClick={() => void addFolder()}>Pick a folder</Go>
            <Quiet onClick={() => next()}>Later</Quiet>
          </>
        )}
      </Foot>
    </>
  );
}

export function ByLink() {
  const { next } = useWay();
  const lists = useOwn((s) => s.lists.length);
  return (
    <>
      <Title>Bring your playlists by link</Title>
      <p className="welcome-lead">
        In Apple Music or Deezer, open a playlist, press Share and copy the link. Paste it here, as
        many as you like. Links from Spotify, YouTube and SoundCloud work too.
      </p>
      <Links
        from="links"
        example="https://music.apple.com/…"
        file="The Music app can also save your whole library as one file: File, Library, Export."
      />
      <Foot key={lists}>
        <Go onClick={() => next(cameIn("links") > 0)}>{cameIn("links") ? "Go on" : "Later"}</Go>
      </Foot>
    </>
  );
}

export function LookStep() {
  const { next } = useWay();
  const theme = useUi((s) => s.theme);
  const own = useUi((s) => s.own);
  return (
    <>
      <Title>Pick a look</Title>
      <p className="welcome-lead">
        Twelve to begin with. Later you can change it or make your own.
      </p>
      <div className="themes welcome-themes" role="radiogroup" aria-label="Look">
        {THEMES.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === theme && !own}
            onClick={() => useUi.setState({ theme: id, own: null })}
          >
            <span className="mini" data-mini={id} aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <b>{name}</b>
          </button>
        ))}
      </div>
      <Foot>
        <Go onClick={() => next()}>Take {own ? own.name : themeOf(theme).name}</Go>
      </Foot>
    </>
  );
}

export function Games() {
  const { next } = useWay();
  const on = useUi((s) => s.overlay);
  const { text, good } = useKeyWords();
  const { key, shown } = useOverlay();
  const [worked, setWorked] = useState(false);
  useEffect(() => {
    if (shown) setWorked(true);
  }, [shown]);
  if (!on)
    return (
      <>
        <Title>Music over your games</Title>
        <p className="welcome-lead">
          One key brings up your queue, your playlists and the search, over any game or program.
          Press it again and you are back.
        </p>
        <Foot>
          <Go onClick={() => useUi.setState({ overlay: true })}>Yes, I want that</Go>
          <Quiet onClick={() => next()}>I do not need it</Quiet>
        </Foot>
      </>
    );
  return (
    <>
      <Title>{worked ? "That is how it works" : "Press it now"}</Title>
      <p className="welcome-lead">
        {worked
          ? "The same key closes it again, and Esc does too. You can change the keys in the settings."
          : "Everything goes dark and your music comes up. Try it once."}
      </p>
      <div className="welcome-key" data-worked={worked || undefined}>
        <GlobalKey large />
        <p data-good={good || undefined}>{text}</p>
      </div>
      <Foot onBack={() => useUi.setState({ overlay: false })}>
        <Go onClick={() => next()}>{worked ? "Go on" : "Go on without a test"}</Go>
        {!worked && key.is !== "ready" && key.is !== "asking" && (
          <Quiet onClick={showOverlay}>Show it to me</Quiet>
        )}
      </Foot>
    </>
  );
}

export function DiscordStep() {
  const { next } = useWay();
  const on = useUi((s) => s.discord);
  const answer = (discord: boolean) => {
    useUi.setState({ discord });
    next();
  };
  return (
    <>
      <Title>Show your music on Discord?</Title>
      <p className="welcome-lead">
        Friends see the song, its cover and how far it is, wherever it plays from. It works by
        itself while Discord is open on this computer.
      </p>
      <Foot>
        <Go onClick={() => answer(true)}>{on ? "Keep showing it" : "Yes, show it"}</Go>
        <Quiet onClick={() => answer(false)}>No, keep it to myself</Quiet>
      </Foot>
      <p className="welcome-small">
        Is Spotify connected to your Discord? Then it can show up there too. Switch its status off
        in Discord, under Connections.
      </p>
    </>
  );
}

export function Stay() {
  const { next } = useWay();
  const { stay: stays, welcome, set } = useUi();
  const never = useSystem((s) => s.tray) === false;
  const [starts, setStarts] = useState(false);
  useEffect(() => {
    autostart().then(setStarts);
  }, []);
  const hides = stays && !never;
  return (
    <>
      <Title>Should it stay around?</Title>
      <p className="welcome-lead">
        For music that goes on while you do something else. The settings can change both at any
        time.
      </p>
      <div className="welcome-choices" role="group" aria-label="Should it stay around?">
        <Choice
          many
          name="Keep playing when I close it"
          about={
            never
              ? "Not on this desktop, it shows no icons of programs"
              : "The window goes, Zoundtrack waits in the tray next to the clock"
          }
          on={hides}
          off={never}
          onPick={() => {
            set({ stay: !stays });
            if (!welcome) stay(!stays);
          }}
        />
        <Choice
          many
          name="Start with the computer"
          about={
            hides
              ? "Quietly in the tray, no window comes up"
              : "Its window is there when you log in"
          }
          on={starts}
          onPick={() => autostart(!starts).then(setStarts)}
        />
      </div>
      <Foot>
        <Go onClick={() => next()}>Go on</Go>
      </Foot>
    </>
  );
}

export function End({ now, onEnter }: { now: Welcome; onEnter: () => void }) {
  const inside = useAccount((s) => s.known && hasLibrary(s.is));
  const library = useInside();
  const { people, songs, lists } = useOwn();
  const theme = useUi((s) => (s.own ? s.own.name : themeOf(s.theme).name));
  const overlay = useUi((s) => s.overlay);
  const discord = useUi((s) => s.discord);
  const tray = useSystem((s) => s.tray);
  const stays = useUi((s) => s.stay) && tray !== false;
  const [starts, setStarts] = useState(false);
  useEffect(() => {
    autostart().then(setStarts);
  }, []);
  const follows = (place: WebPlace) => {
    const p = people.find((x) => x.place === place);
    if (!p) return "Songs play from there";
    const all = [
      p.loved.length && count(p.loved.length, "like"),
      p.lists.length && count(p.lists.length, "playlist"),
    ].filter(Boolean);
    return all.length ? `${all.join(" and ")} from ${p.name}` : `Connected to ${p.name}`;
  };
  const say: Record<PickId, string> = {
    spotify: inside
      ? library || "Your library is connected"
      : cameIn("spotify")
        ? `${count(cameIn("spotify"), "playlist")} by link`
        : "Bring playlists by link whenever you want",
    youtube: follows("youtube"),
    soundcloud: follows("soundcloud"),
    files: count(songs.length, "song"),
    links: `${count(cameIn("links") || lists.length, "playlist")} by link`,
  };
  const ready = PICKS.filter((p) => now.picks.includes(p.id));
  return (
    <>
      <Title>Your record is ready</Title>
      <ul className="welcome-sum">
        {ready.map((p) => {
          const done = now.done.includes(p.id);
          return (
            <li key={p.id} data-done={done || undefined}>
              <i style={{ background: done ? p.color : undefined }} />
              <b>{p.name}</b>
              <span>{done ? say[p.id] : "Left out. The settings have it whenever you want"}</span>
            </li>
          );
        })}
        <li data-done="">
          <CheckIcon size={13} weight="bold" />
          <b>Look</b>
          <span>
            {theme}
            {overlay ? ", with the overlay for games" : ""}
          </span>
        </li>
        <li data-done="">
          <CheckIcon size={13} weight="bold" />
          <b>Start</b>
          <span>
            {starts ? "With the computer" : "When you open it"}
            {stays ? ", and stays in the tray" : ""}
          </span>
        </li>
        {discord && (
          <li data-done="">
            <CheckIcon size={13} weight="bold" />
            <b>Discord</b>
            <span>Friends see what you listen to</span>
          </li>
        )}
      </ul>
      <Foot>
        <Go onClick={onEnter}>Walk in</Go>
      </Foot>
    </>
  );
}
