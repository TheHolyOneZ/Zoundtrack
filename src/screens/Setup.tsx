import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  DownloadSimpleIcon,
  ShieldWarningIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { Cover } from "@/components/Cover";
import { Button } from "@/components/ui";
import { type Account, account, hasLibrary, useAccount } from "@/lib/account";
import { names } from "@/lib/names";
import { useNav } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { type Phase, type Problem, setup, useSound } from "@/lib/sound";
import { toast, useUi } from "@/lib/ui";
import { system } from "@/lib/window";

const STEPS = ["Log in with Spotify", "Get Soloist", "Get your key", "Connect once", "Listen"];

const stepOf = (phase: Phase) =>
  ({
    impossible: 1,
    notInstalled: 1,
    expired: 1,
    noKey: 2,
    starting: 3,
    pairing: 3,
    failed: 3,
    ready: 4,
  })[phase.is];

const PROBLEMS: Record<string, string> = {
  offline: "Spotify's server did not answer. Check your connection and try again.",
  wrongFile:
    "This is not a Soloist archive for this computer. Take the file straight from Spotify's page.",
  noVersion: "Spotify has no Soloist for this system.",
  keyFormat: "This does not look like a key. Copy it again, without spaces.",
  notInstalled: "Soloist is missing. Go back one step and download it.",
};
const explain = (e: unknown) => {
  const problem = e as Problem;
  return typeof problem === "string"
    ? (PROBLEMS[problem] ?? problem)
    : `This did not work: ${problem?.system ?? "unknown reason"}`;
};

export function Trouble({ children }: { children: ReactNode }) {
  return (
    <p className="trouble" role="alert">
      <WarningCircleIcon size={18} />
      <span>{children}</span>
    </p>
  );
}

function Terminal({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="terminal">
      <code>{text}</code>
      <button
        type="button"
        aria-label="Copy command"
        onClick={() =>
          navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          })
        }
      >
        {copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
      </button>
    </div>
  );
}

function LogIn({ is }: { is: Account }) {
  const [error, setError] = useState(false);
  if (is === "free")
    return (
      <>
        <h2>This account has no Premium</h2>
        <p>
          Spotify only lets Premium accounts into other players, for playing and also for reading
          the library.
        </p>
        <Button kind="main" onClick={() => account.login().catch(() => setError(true))}>
          Use another account
        </Button>
        <p>
          Your playlists still get here: open one on Spotify, copy its link and paste it anywhere in
          Zoundtrack.
        </p>
        <Instead />
      </>
    );
  if (is === "browser")
    return (
      <>
        <h2>Your browser is open</h2>
        <p>Log in there and allow the access. This window goes on by itself.</p>
        <p className="wait" role="status">
          <i />
          Waiting for Spotify
        </p>
        <Button kind="quiet" className="setup-back" onClick={() => account.cancel()}>
          Cancel
        </Button>
      </>
    );
  return (
    <>
      <h2>Log in with Spotify</h2>
      <p>
        This brings in your playlists and liked songs. You log in on Spotify's own page, so
        Zoundtrack never sees your password.
      </p>
      <Button
        kind="main"
        onClick={() => {
          setError(false);
          account.login().catch(() => setError(true));
        }}
      >
        Open the login
        <ArrowUpRightIcon size={16} />
      </Button>
      {error && <Trouble>The login was not finished. Try it again.</Trouble>}
      <p className="setup-small">
        Spotify's page names its own app there. That is right: Zoundtrack uses the same door. The
        key it gets is kept in your system's password store.
      </p>
    </>
  );
}

function Instead() {
  return (
    <div className="instead">
      <div>
        <b>Or play from YouTube Music and SoundCloud</b>
        <p>
          Zoundtrack finds each song there and plays it in their own players, with their ads. Both
          services do not want that, so it is your own risk. No Premium and no phone needed.
        </p>
      </div>
      <Button
        onClick={() => {
          useUi.setState({ web: true, places: ["youtube", "soundcloud", "spotify"] });
          useNav.getState().replace({ at: "home" });
          toast("Songs play from YouTube Music first now. You can change that in the settings.");
        }}
      >
        Use this
      </Button>
    </div>
  );
}

export function GetSoloist({ expired }: { expired: boolean }) {
  const [part, setPart] = useState<number | null | "idle">("idle");
  const [error, setError] = useState<string | null>(null);
  const busy = part !== "idle";
  const run = (job: () => Promise<unknown>) => {
    setError(null);
    job()
      .catch((e) => setError(explain(e)))
      .finally(() => setPart("idle"));
  };
  return (
    <>
      <h2>{expired ? "Soloist needs an update" : "Get Soloist"}</h2>
      <p>
        {expired
          ? "Every version of Soloist stops working after 90 days. Download the new one, your key and your phone stay connected."
          : "Spotify blocks many accounts in other players. Soloist is Spotify's own small player without a window, so it works: it makes the sound, Zoundtrack does everything else. Your computer gets it straight from Spotify, about 14 MB."}
      </p>
      <div className="setup-act">
        <Button
          kind="main"
          disabled={busy}
          onClick={() => {
            setPart(null);
            run(() => setup.download(setPart));
          }}
        >
          <DownloadSimpleIcon size={17} />
          {busy ? "Downloading" : expired ? "Download the new version" : "Download Soloist"}
        </Button>
        <Button kind="quiet" disabled={busy} onClick={() => run(setup.pickFile)}>
          I have the file already
        </Button>
      </div>
      {busy && (
        <div className="load" role="progressbar" aria-label="Download">
          <i style={{ transform: `scaleX(${typeof part === "number" ? part : 0.04})` }} />
        </div>
      )}
      {error && <Trouble>{error}</Trouble>}
      <p className="setup-small">
        Using Soloist means accepting{" "}
        <button type="button" className="link" onClick={() => setup.open("terms")}>
          Spotify's terms of use
        </button>
        . You can also{" "}
        <button type="button" className="link" onClick={() => setup.open("download")}>
          download it by hand
        </button>
        .
      </p>
    </>
  );
}

export function GetKey() {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setBusy(true);
    setError(null);
    setup
      .saveKey(key)
      .then(() => setKey(""))
      .catch((e) => setError(explain(e)))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <h2>Get your key</h2>
      <ol className="todo">
        <li>
          Open Spotify's key page and log in with your <b>Premium</b> account.
        </li>
        <li>Accept the terms if Spotify asks for it.</li>
        <li>Generate a key and copy it.</li>
      </ol>
      <Button onClick={() => setup.open("key")}>
        Open Spotify's key page
        <ArrowUpRightIcon size={16} />
      </Button>
      <form
        className="key-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (key.trim() && !busy) save();
        }}
      >
        <label className="field">
          <span>Your key</span>
          <span className="field-line">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste it here"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </span>
        </label>
        <Button kind="main" type="submit" disabled={!key.trim() || busy}>
          Save key
        </Button>
      </form>
      {error && <Trouble>{error}</Trouble>}
      <p className="setup-small">
        Treat the key like a password and never show it to anyone. Zoundtrack hands it to Soloist
        and keeps no copy.
      </p>
    </>
  );
}

export function Pair({ phase, device }: { phase: Phase; device: string }) {
  const opening = useSound((s) => s.opening);
  const [help, setHelp] = useState(false);
  if (phase.is === "failed")
    return (
      <>
        <h2>Soloist does not start</h2>
        <p>
          {phase.why
            ? `It says: “${phase.why}”`
            : "It ended right after the start, several times in a row."}
        </p>
        <div className="setup-act">
          <Button kind="main" onClick={() => setup.restart()}>
            Try again
          </Button>
          <Button kind="quiet" onClick={() => setup.forget()}>
            Enter the key again
          </Button>
        </div>
      </>
    );
  return (
    <>
      <h2>Connect once with your phone</h2>
      <p>
        Soloist has no login page. It takes the login from a Spotify app, and only that app can hand
        it over. After this one time you never need the phone again. A tablet or another computer
        works too.
      </p>
      {opening && (
        <section className="firewall">
          <h3>
            <ShieldWarningIcon size={18} />
            Your firewall is in the way
          </h3>
          <p>
            It blocks your phone from reaching this computer. Open it for your home network with
            this line in a terminal. It asks for your password.
          </p>
          <Terminal text={opening.open} />
        </section>
      )}
      <ol className="todo">
        {system !== "Linux" && (
          <li>
            {system === "Windows"
              ? "If Windows asks whether soloist.exe may use your network, allow it for private networks."
              : "If macOS asks whether Zoundtrack may find devices in your network, allow it."}
          </li>
        )}
        <li>Your phone has to be in the same network as this computer, without a VPN.</li>
        <li>Open Spotify on the phone and play any song.</li>
        <li>
          Tap the device icon next to the song and choose <b>{device}</b>.
        </li>
      </ol>
      <p className="wait" role="status">
        <i />
        {phase.is === "starting" ? "Starting Soloist" : `Waiting until you choose ${device}`}
      </p>
      <button
        type="button"
        className="link setup-help"
        aria-expanded={help}
        onClick={() => setHelp(!help)}
      >
        {device} is not in the list, or nothing happens
      </button>
      {help && (
        <ul className="tips">
          <li>Guest Wi-Fi keeps devices apart. Use the normal one.</li>
          <li>
            Switch off VPNs on both devices, then close Spotify on the phone and open it again.
          </li>
          <li>
            A wrong key also only shows here, because Soloist cannot check it earlier.{" "}
            <button type="button" className="link" onClick={() => setup.forget()}>
              Enter the key again
            </button>
          </li>
        </ul>
      )}
    </>
  );
}

export function Listen({ go }: { go?: () => void }) {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const opening = useSound((s) => s.opening);
  return (
    <>
      <h2>{song && playing ? "It plays" : "Connected"}</h2>
      {song ? (
        <div className="heard">
          <Cover src={song.album.cover} size={84} shown={84} />
          <div>
            <b title={song.title}>{song.title}</b>
            <p>{names(song.artists)}</p>
            <p className="setup-small">{playing ? "Playing on this computer" : "Paused"}</p>
          </div>
        </div>
      ) : (
        <p>Press play on your phone. The song shows up here and comes out of this computer.</p>
      )}
      {opening && (
        <section className="firewall" data-calm>
          <h3>Close your firewall again</h3>
          <p>Zoundtrack is connected and no longer needs the opening.</p>
          <Terminal text={opening.close} />
        </section>
      )}
      <div className="setup-act">
        <Button kind="main" onClick={go ?? (() => useNav.getState().replace({ at: "home" }))}>
          {go ? "Go on" : "Open Zoundtrack"}
          <ArrowRightIcon size={16} />
        </Button>
      </div>
    </>
  );
}

export function Setup() {
  const { phase, device } = useSound((s) => s.state);
  const is = useAccount((s) => s.is);
  const now = hasLibrary(is) ? stepOf(phase) : 0;
  return (
    <main className="setup">
      <div className="setup-t">
        <h1>Set up</h1>
        <p className="connect-lead">First your music, then the sound. You do this once.</p>
        <ol className="steps">
          {STEPS.map((text, i) => (
            <li
              key={text}
              data-done={i < now || undefined}
              aria-current={i === now ? "step" : undefined}
            >
              <span>{i < now ? <CheckIcon size={14} weight="bold" /> : i + 1}</span>
              {text}
            </li>
          ))}
        </ol>
        {now < 4 && (
          <Button
            kind="quiet"
            className="setup-later"
            onClick={() => {
              useNav.getState().replace({ at: "home" });
              toast("You find this again in the settings.");
            }}
          >
            Not now
          </Button>
        )}
      </div>
      <section className="setup-pane glass">
        <div className="setup-in" aria-live="polite">
          {now === 0 ? (
            <LogIn is={is} />
          ) : phase.is === "impossible" ? (
            <>
              <h2>Not possible on this computer</h2>
              <p>
                Spotify offers Soloist for Linux, for Windows on Intel and AMD, and for Macs with an
                Apple chip.
              </p>
              <Instead />
            </>
          ) : now === 1 ? (
            <>
              <GetSoloist expired={phase.is === "expired"} />
              <Instead />
            </>
          ) : now === 2 ? (
            <GetKey />
          ) : now === 3 ? (
            <Pair phase={phase} device={device} />
          ) : (
            <Listen />
          )}
        </div>
      </section>
    </main>
  );
}
