import {
  ArrowUpRightIcon,
  CheckIcon,
  ClipboardTextIcon,
  DotsThreeIcon,
  ExportIcon,
  ImageIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Cover } from "@/components/Cover";
import { Block, Guided, Part, useFits } from "@/components/Guided";
import { FloatPanel } from "@/components/lyrics/FloatPanel";
import { GlobalKey, useKeyWords } from "@/components/over/GlobalKey";
import { PLACE } from "@/components/People";
import { Button, MenuButton, Slide, Tabs, Tip, Toggle } from "@/components/ui";
import { shelfId, useExtensions } from "@/ext/host";
import { type Account, account, hasLibrary, useAccount } from "@/lib/account";
import { disconnect, sync, useFollow } from "@/lib/follow";
import { ago, count } from "@/lib/format";
import { giveBackup, giveTheme } from "@/lib/hub";
import type { WebPlace } from "@/lib/match";
import { MOODS } from "@/lib/moods";
import { go, useNav } from "@/lib/nav";
import { DARK, type OverLook, type OverWish, overOf, SIZE, shelvesOf } from "@/lib/over-look";
import { canOverlay, showOverlay } from "@/lib/overlay";
import { useOwn } from "@/lib/own";
import {
  deleteTheme,
  dropBackground,
  makeTheme,
  setBackground,
  tuneBackground,
  useThemes,
  useWorn,
} from "@/lib/own-themes";
import { css } from "@/lib/palette";
import { useCurrent } from "@/lib/player";
import { setup, useSound } from "@/lib/sound";
import { autostart, type Light, light, startAgain, stay, useSystem } from "@/lib/system";
import { BASES, grounds, hasPicture, type OwnTheme } from "@/lib/theme";
import { toast, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { wear } from "@/lib/wear";
import { inApp, system } from "@/lib/window";
import logo from "@/logo.png";
import { THEMES, themeOf } from "@/themes";
import { Level } from "./Folders";
import { NOTICE } from "./notice";
import { Page } from "./parts";
import { Sources } from "./Sources";

function Row({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  if (!useFits(title, sub)) return null;
  return (
    <div className="set">
      <span>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {children}
    </div>
  );
}

const LINKS = [
  {
    page: "home",
    name: "zsync.eu/zoundtrack",
    about: "Homepage, downloads and guides",
    url: "https://zsync.eu/zoundtrack/",
  },
  {
    page: "code",
    name: "TheHolyOneZ/Zoundtrack",
    about: "Source code and issues on GitHub",
    url: "https://github.com/TheHolyOneZ/Zoundtrack",
  },
  {
    page: "tools",
    name: "zsync.eu",
    about: "More tools by TheHolyOneZ",
    url: "https://zsync.eu/",
  },
  {
    page: "mods",
    name: "zlogic.eu",
    about: "Game mods by TheHolyOneZ",
    url: "https://zlogic.eu/",
  },
] as const;

function AboutLinks() {
  return (
    <div className="about-links">
      {LINKS.map(({ page, name, about, url }) => (
        <button
          key={page}
          type="button"
          onClick={() => (inApp ? setup.open(page) : window.open(url, "_blank", "noopener"))}
        >
          <span>
            <b>{name}</b>
            <small>{about}</small>
          </span>
          <ArrowUpRightIcon size={15} />
        </button>
      ))}
    </div>
  );
}

function Themes() {
  const theme = useUi((s) => s.theme);
  const own = useUi((s) => s.own);
  const mine = useThemes((s) => s.all);
  return (
    <div className="themes" role="radiogroup" aria-label="Theme">
      {THEMES.map(({ id, name, about }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === theme && !own}
          onClick={(e) => wear({ theme: id, own: null }, e.currentTarget.children[0])}
        >
          <span className="mini" data-mini={id} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <b>{name}</b>
          <small>{about}</small>
        </button>
      ))}
      {mine.map((t) => (
        <OwnTile key={t.id} theme={t} on={own?.id === t.id} />
      ))}
      <button type="button" className="theme-new" onClick={() => makeTheme()}>
        <span className="mini" aria-hidden="true">
          <PlusIcon size={22} weight="light" />
        </span>
        <b>Make your own</b>
        <small>Colors, letters, pictures</small>
      </button>
    </div>
  );
}

function OwnTile({ theme, on }: { theme: OwnTheme; on: boolean }) {
  const base = themeOf(theme.base);
  const { light } = BASES[theme.base];
  const [first, second] = theme.colors ?? ["#7c74a8", "#4a5fa8"];
  const g = grounds(theme.ground ?? (light ? "#f4f0e6" : "#14121a"), light);
  const paint = {
    "--m1": first,
    "--m2": second,
    "--m-ground": css(g.ground),
    "--m-text": css(g.text),
    "--m-round": `${theme.corners ?? 12}px`,
    "--m-picture": theme.picture ? `url("${theme.picture.src}")` : undefined,
  } as CSSProperties;
  return (
    <div className="theme-own">
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={(e) => wear({ theme: theme.base, own: theme }, e.currentTarget.children[0])}
      >
        <span className="mini" data-own="" style={paint} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <b>{theme.name}</b>
        <small>{theme.by ? `By ${theme.by}` : `Made from ${base.name}`}</small>
      </button>
      <MenuButton
        items={() => [
          {
            icon: <PencilSimpleIcon size={17} weight="light" />,
            text: "Change",
            run: () => makeTheme(theme),
          },
          {
            icon: <ClipboardTextIcon size={17} weight="light" />,
            text: "Copy as a code",
            side: "for a chat",
            run: () => void giveTheme(theme, "code"),
          },
          {
            icon: <ExportIcon size={17} weight="light" />,
            text: "Save as a file",
            run: () => void giveTheme(theme, "file"),
          },
          "gap",
          {
            icon: <TrashIcon size={17} weight="light" />,
            text: "Delete",
            run: () => void deleteTheme(theme),
          },
        ]}
      >
        <button type="button" className="ibtn" data-size="sm" aria-label={`More for ${theme.name}`}>
          <DotsThreeIcon size={18} weight="bold" />
        </button>
      </MenuButton>
    </div>
  );
}

function Background() {
  const file = useRef<HTMLInputElement>(null);
  const own = useUi((s) => s.own);
  const base = useUi((s) => s.theme);
  const picture = own && hasPicture(own) ? own.picture : null;
  const can = !!BASES[own?.base ?? base].picture;
  return (
    <>
      <Row
        title="Your own background"
        sub={
          can
            ? "Any picture, behind the whole window"
            : "Any picture, behind the whole window. This look has no place for one, so it changes to Room"
        }
      >
        <span className="set-two">
          {picture && (
            <Button kind="quiet" onClick={() => void dropBackground()}>
              Take away
            </Button>
          )}
          <Button onClick={() => file.current?.click()}>
            {picture ? (
              <i className="set-picture" style={{ backgroundImage: `url("${picture.src}")` }} />
            ) : (
              <ImageIcon size={17} weight="light" />
            )}
            {picture ? "Another one" : "Choose a picture"}
          </Button>
        </span>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const [chosen] = e.target.files ?? [];
            e.target.value = "";
            if (chosen) void setBackground(chosen);
          }}
        />
      </Row>
      {picture && (
        <>
          <Row title="Veil over the picture" sub="More of it makes everything easier to read">
            <span className="set-slide">
              <Slide
                label="Veil"
                value={picture.veil}
                max={100}
                step={5}
                live
                say={(v) => `${Math.round(v)} %`}
                onChange={(v) => tuneBackground({ veil: Math.round(v) })}
              />
              <output>{Math.round(picture.veil)} %</output>
            </span>
          </Row>
          <Row title="Blur" sub="A calm picture keeps the words in front">
            <span className="set-slide">
              <Slide
                label="Blur"
                value={picture.blur}
                max={60}
                step={2}
                live
                say={(v) => `${Math.round(v)} pixels`}
                onChange={(v) => tuneBackground({ blur: Math.round(v) })}
              />
              <output>{Math.round(picture.blur)}</output>
            </span>
          </Row>
        </>
      )}
    </>
  );
}

function Moods() {
  const mood = useUi((s) => s.mood);
  const cover = useCurrent()?.album.cover ?? null;
  return (
    <div className="moods" role="radiogroup" aria-label="Colors">
      {MOODS.map(([id, name, [a, b, c]]) => (
        <Tip key={id} text={id === "cover" ? "From the cover" : name} side="top">
          <button
            type="button"
            role="radio"
            aria-label={name}
            aria-checked={id === mood}
            style={
              a ? { background: `linear-gradient(125deg, ${a} 52%, ${b} 52% 76%, ${c} 76%)` } : {}
            }
            onClick={(e) => wear({ mood: id }, e.currentTarget)}
          >
            {id === "cover" && <Cover src={cover} shown={30} />}
          </button>
        </Tip>
      ))}
    </div>
  );
}

const paceName = (pace: number) => (pace < 0.7 ? "Thick" : pace < 1.3 ? "Medium" : "Thin");

function Autostart() {
  const [on, setOn] = useState(false);
  const { beginHidden, stay, set } = useUi();
  useEffect(() => {
    autostart().then(setOn);
  }, []);
  return (
    <>
      <Row title="Start with the computer" sub="Zoundtrack is there when you log in">
        <Toggle
          label="Start with the computer"
          on={on}
          onChange={(want) => autostart(want).then(setOn)}
        />
      </Row>
      {on && stay && (
        <Row title="Start without a window" sub="Only the icon in the tray, until you click it">
          <Toggle
            label="Start without a window"
            on={beginHidden}
            onChange={(beginHidden) => set({ beginHidden })}
          />
        </Row>
      )}
    </>
  );
}

function VideoMemory() {
  const [is, setIs] = useState<Light | null>(null);
  useEffect(() => {
    light().then(setIs);
  }, []);
  if (!is || system !== "Linux") return null;
  const waits = is.on !== is.now;
  return (
    <Row
      title="Use less video memory"
      sub={
        waits
          ? "Changes when Zoundtrack starts again. The music stops then"
          : "Good next to games or with a small graphics card. Long lists scroll a little less smoothly"
      }
    >
      <span className="set-two">
        {waits && <Button onClick={startAgain}>Restart now</Button>}
        <Toggle
          label="Use less video memory"
          on={is.on}
          onChange={(on) => light(on).then((now) => now && setIs(now))}
        />
      </span>
    </Row>
  );
}

function Closing() {
  const { stay: on, set } = useUi();
  const tray = useSystem((s) => s.tray);
  const never = tray === false;
  return (
    <Row
      title="Keep playing when the window closes"
      sub={
        never
          ? "This desktop shows no icons of programs, so closing the window ends Zoundtrack"
          : "Zoundtrack waits in the tray. Its icon there brings it back, or ends it"
      }
    >
      <Toggle
        label="Keep playing when the window closes"
        on={on && !never}
        off={never}
        onChange={(on) => {
          set({ stay: on });
          stay(on);
        }}
      />
    </Row>
  );
}

const PLAYER: Record<string, string> = {
  ready: "Soloist plays your music",
  starting: "Soloist is starting",
  pairing: "Soloist waits for your phone",
  expired: "Soloist needs an update",
  failed: "Soloist does not start",
  impossible: "Spotify has no Soloist for this computer",
};

function SoundRow() {
  const { phase, daysLeft } = useSound((s) => s.state);
  const ready = phase.is === "ready";
  const soon = ready && daysLeft !== null && daysLeft <= 14;
  return (
    <Row
      title="Player"
      sub={
        soon
          ? `Soloist stops in ${count(daysLeft, "day")}, get the new version`
          : (PLAYER[phase.is] ?? "Not set up yet, there is no sound")
      }
    >
      <Button
        onClick={() =>
          soon
            ? setup.download(() => {}).catch(() => toast("Spotify's server did not answer"))
            : useNav.getState().go({ at: "setup" })
        }
      >
        {soon ? "Update" : ready ? "Show" : "Set up sound"}
      </Button>
    </Row>
  );
}

const ACCOUNT: Record<Account, string> = {
  none: "Not logged in, your library is not here yet",
  browser: "Waiting for the login in your browser",
  connecting: "Connecting",
  ready: "Your library is connected",
  offline: "No connection, you see the library from last time",
  free: "This account has no Premium",
};

function AccountRow() {
  const is = useAccount((s) => s.is);
  return (
    <Row title="Spotify" sub={ACCOUNT[is]}>
      {hasLibrary(is) ? (
        <Button onClick={() => account.logout()}>Log out</Button>
      ) : (
        <Button onClick={() => useNav.getState().go({ at: "setup" })}>Log in</Button>
      )}
    </Row>
  );
}

function KeyRow() {
  const phase = useSound((s) => s.state.phase.is);
  if (["impossible", "notInstalled", "noKey"].includes(phase)) return null;
  return (
    <Row title="Soloist" sub="Keeps its key and the pairing with your phone on this computer">
      <Button
        onClick={() => {
          setup.forget();
          useNav.getState().go({ at: "setup" });
        }}
      >
        Forget both
      </Button>
    </Row>
  );
}

const KEEPS: Record<WebPlace, string> = {
  soundcloud: "Likes and playlists of your profile, without a password",
  youtube: "Public playlists of your channel, without a password",
};
function LinkedRow({ place }: { place: WebPlace }) {
  const p = useOwn((s) => s.people.find((x) => x.place === place));
  const going = useFollow((s) => s[place]);
  const connect = () => useUi.setState({ linking: { place, text: "" } });
  if (!p)
    return (
      <Row title={PLACE[place]} sub={KEEPS[place]}>
        <Button onClick={connect}>Connect</Button>
      </Row>
    );
  const has = [
    p.loved.length > 0 && count(p.loved.length, "like"),
    p.lists.length > 0 && count(p.lists.length, "playlist"),
  ].filter(Boolean);
  const say = going
    ? "Looking for what is new"
    : [...has, p.at ? `looked ${ago(p.at)}` : "not looked yet"].join(", ");
  return (
    <Row title={`${PLACE[place]}: ${p.name}`} sub={say}>
      <span className="set-two">
        <Button
          disabled={!!going}
          onClick={() => sync(place).catch(() => toast(`${PLACE[place]} does not answer`))}
        >
          Look now
        </Button>
        <Button onClick={connect}>Change</Button>
        <Button
          kind="quiet"
          onClick={() =>
            done(
              `${PLACE[place]} is not connected any more. What came in stays here.`,
              PLACE[place],
              disconnect(place),
            )
          }
        >
          Disconnect
        </Button>
      </span>
    </Row>
  );
}

const KINDS: { id: OverLook["arrange"]; name: string; about: string }[] = [
  { id: "shelves", name: "Shelves", about: "Records over the whole screen" },
  { id: "strip", name: "Band", about: "At the bottom, the game stays in view" },
  { id: "side", name: "List", about: "One narrow side of the screen" },
];
const SHELVES: Record<string, string> = {
  queue: "Queue",
  lists: "Playlists",
  liked: "Liked songs",
};
const PARTS = [
  ["player", "Player"],
  ["clock", "Clock"],
  ["hints", "Keys"],
  ["light", "Light of the record"],
] as const;

function Some({
  label,
  options,
}: {
  label: string;
  options: { id: string; name: string; on: boolean; turn: () => void }[];
}) {
  return (
    <span className="over-some" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="checkbox" aria-checked={o.on} onClick={o.turn}>
          {o.on && <CheckIcon size={13} weight="bold" />}
          {o.name}
        </button>
      ))}
    </span>
  );
}

function OverlayLook() {
  const { over, set } = useUi();
  const theme = useWorn()?.overlay ?? null;
  const running = useExtensions((s) => s.running);
  const now = overOf(over, theme);
  const change = (values: OverWish) => set({ over: { ...over, ...values } });
  const extra = Object.entries(running).flatMap(([id, r]) =>
    r.shelves.map((s) => ({ id: shelfId(id, s.id), name: s.title })),
  );
  const shelves = shelvesOf(
    now.shelves,
    extra.map((e) => e.id),
  );
  const seen = useFits("overlay look arrange shelves band list side strip");
  return (
    <>
      {seen && (
        <div className="over-kinds" role="radiogroup" aria-label="Where everything stands">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={now.arrange === k.id}
              onClick={() => change({ arrange: k.id })}
            >
              <span data-kind={k.id} data-edge={now.edge} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              <b>{k.name}</b>
              <small>{k.about}</small>
            </button>
          ))}
        </div>
      )}
      {now.arrange === "side" && (
        <Row title="Which side" sub="Take the one where your game has nothing important">
          <Tabs
            label="Which side"
            value={now.edge}
            onChange={(edge) => change({ edge })}
            options={[
              ["left", "Left"],
              ["right", "Right"],
            ]}
          />
        </Row>
      )}
      <Row title="How dark it gets" sub="With less you see more of the game behind it">
        <span className="set-slide">
          <Slide
            label="How dark it gets"
            value={now.dark - DARK.min}
            max={DARK.max - DARK.min}
            step={5}
            live
            say={(v) => `${Math.round(v + DARK.min)} %`}
            onChange={(v) => change({ dark: Math.round((v + DARK.min) / 5) * 5 })}
          />
          <output>{now.dark} %</output>
        </span>
      </Row>
      <Row title="How large it is">
        <span className="set-slide">
          <Slide
            label="How large it is"
            value={now.size - SIZE.min}
            max={SIZE.max - SIZE.min}
            step={5}
            live
            say={(v) => `${Math.round(v + SIZE.min)} %`}
            onChange={(v) => change({ size: Math.round((v + SIZE.min) / 5) * 5 })}
          />
          <output>{now.size} %</output>
        </span>
      </Row>
      <Row title="Shelves" sub="Extensions can bring more of them">
        <Some
          label="Shelves"
          options={shelves.map((s) => ({
            id: s.id,
            name: SHELVES[s.id] ?? extra.find((e) => e.id === s.id)?.name ?? "",
            on: !s.off,
            turn: () =>
              change({ shelves: shelves.map((o) => (o.id === s.id ? { ...o, off: !o.off } : o)) }),
          }))}
        />
      </Row>
      <Row title="What else is there">
        <Some
          label="What else is there"
          options={PARTS.map(([id, name]) => ({
            id,
            name,
            on: now[id],
            turn: () => change({ [id]: !now[id] }),
          }))}
        />
      </Row>
      {Object.keys(over).length > 0 && (
        <Row
          title="Your own overlay"
          sub={theme ? "The theme you wear has another idea for it" : "Changed by you"}
        >
          <Button
            onClick={() => {
              set({ over: {} });
              done("The overlay looks as usual again", "the overlay", () => set({ over }));
            }}
          >
            As usual
          </Button>
        </Row>
      )}
    </>
  );
}

function OverlayRows({ name }: { name: string; also: string }) {
  const { overlay, overlayGoes, set } = useUi();
  const { text } = useKeyWords();
  return (
    <Part name={name}>
      <Row
        title="Music over everything"
        sub="One key brings up your queue, playlists and search, also over a game in full screen"
      >
        <Toggle label="Overlay" on={overlay} onChange={(on) => set({ overlay: on })} />
      </Row>
      {overlay && (
        <>
          <Row title="The keys" sub={text}>
            <GlobalKey />
          </Row>
          <OverlayLook />
          <Row title="After you picked something" sub="Stay for more, or go straight back">
            <Tabs
              label="After you picked something"
              value={overlayGoes ? "goes" : "stays"}
              onChange={(v) => set({ overlayGoes: v === "goes" })}
              options={[
                ["stays", "Stay open"],
                ["goes", "Close"],
              ]}
            />
          </Row>
          <Row
            title="Try it"
            sub="A game that still hides it needs “Borderless window” in its own video settings"
          >
            <Button onClick={showOverlay}>Open it now</Button>
          </Row>
        </>
      )}
    </Part>
  );
}

export function Settings() {
  const ui = useUi();
  const extended = useExtensions((s) => s.all.filter((e) => e.on).length);
  return (
    <Page label="Settings">
      {() => (
        <Guided title="Settings" placeholder="Find a setting">
          <Part name="Look" also="theme design style">
            <Block about="theme room notch cinema neon blocks receiver amp terminal arcade print gazette device make your own">
              <Themes />
            </Block>
            <Row title="Where things stand" sub="Move or hide parts of home, buttons and places">
              <Button onClick={() => ui.set({ arranging: true })}>Arrange</Button>
            </Row>
            <Row
              title="A theme from somebody else"
              sub="Paste its code, open its file, or drop it on the window"
            >
              <Button onClick={() => ui.set({ hub: "in" })}>Bring it in</Button>
            </Row>
            <Background />
            <Row title="Colors" sub="From each cover, or always the same">
              <Moods />
            </Row>
            <Row title="Song rows" sub="Roomy shows larger covers, dense shows more songs">
              <Tabs
                label="Song rows"
                value={ui.rows}
                options={[
                  ["roomy", "Roomy"],
                  ["dense", "Dense"],
                ]}
                onChange={(rows) => ui.set({ rows })}
              />
            </Row>
            <Row title="Movement" sub="Lively has slime, turning covers and flying hearts">
              <Tabs
                label="Movement"
                value={ui.motion}
                options={[
                  ["lively", "Lively"],
                  ["calm", "Calm"],
                ]}
                onChange={(motion) => ui.set({ motion })}
              />
            </Row>
            {ui.motion === "lively" && (
              <Row
                title="Keep moving behind other windows"
                sub="Off saves power: everything waits while you work somewhere else"
              >
                <Toggle
                  label="Keep moving behind other windows"
                  on={ui.restless}
                  onChange={(restless) => ui.set({ restless })}
                />
              </Row>
            )}
            {ui.motion === "lively" && (
              <Row
                title="Slime"
                sub="Thick slime flows slowly, thin slime follows the mouse quickly"
              >
                <span className="set-slide">
                  <Slide
                    label="Slime"
                    value={ui.pace}
                    max={2}
                    step={0.1}
                    live
                    say={(v) => paceName(v)}
                    onChange={(v) => ui.set({ pace: Math.round(Math.max(0.4, v) * 20) / 20 })}
                  />
                  <output>{paceName(ui.pace)}</output>
                </span>
              </Row>
            )}
            {ui.theme === "room" && (
              <>
                <Row title="Light from the cover" sub="How strongly the record colors the room">
                  <span className="set-slide">
                    <Slide
                      label="Light from the cover"
                      value={ui.light}
                      max={100}
                      step={5}
                      live
                      say={(v) => `${Math.round(v)} %`}
                      onChange={(light) => ui.set({ light: Math.round(light) })}
                    />
                    <output>{ui.light} %</output>
                  </span>
                </Row>
                <Row title="Panes" sub="Solid is lighter on old graphics cards">
                  <Tabs
                    label="Panes"
                    value={ui.glass}
                    options={[
                      ["glass", "Glass"],
                      ["solid", "Solid"],
                    ]}
                    onChange={(glass) => ui.set({ glass })}
                  />
                </Row>
              </>
            )}
            <VideoMemory />
          </Part>

          <Part name="Accounts" also="login log out connect">
            <AccountRow />
            <KeyRow />
            <LinkedRow place="soundcloud" />
            <LinkedRow place="youtube" />
          </Part>

          <Part name="Where music comes from" also="source order play from">
            <Block about="spotify youtube music soundcloud soloist order first place">
              <Sources />
            </Block>
            <Row
              title="Folders and rules"
              sub="New music comes in by itself and finds its playlist"
            >
              <Button onClick={() => go({ at: "folders" })}>Open</Button>
            </Row>
          </Part>

          <Part name="Sound" also="audio music">
            <SoundRow />
            <Row title="Equalizer" sub="Ten bands, changes while you listen">
              <Button onClick={() => ui.set({ equalizer: true })}>Open</Button>
            </Row>
            <Level />
            <Row title="Fade between songs" sub="Works for your own files">
              <span className="set-slide">
                <Slide
                  label="Fade between songs"
                  value={ui.fade}
                  max={12}
                  step={1}
                  live
                  say={(v) => (v < 0.5 ? "Off" : `${Math.round(v)} s`)}
                  onChange={(v) => ui.set({ fade: Math.round(v) })}
                />
                <output>{ui.fade ? `${ui.fade} s` : "Off"}</output>
              </span>
            </Row>
            <Row title="When the queue ends" sub="Go on with songs that fit the last one">
              <Toggle
                label="Go on with songs that fit"
                on={ui.goOn}
                onChange={(goOn) => ui.set({ goOn })}
              />
            </Row>
          </Part>

          <Part name="Lyrics" also="words karaoke font desktop">
            <Row
              title="Over the whole window"
              sub="Their look, other versions and the timing are at the top there"
            >
              <Button onClick={() => ui.set({ stage: true })}>Open</Button>
            </Row>
            <FloatPanel />
          </Part>

          <Part name="Window and start" also="tray autostart system close quit background">
            <Closing />
            <Autostart />
            <Row
              title="A new song begins"
              sub="The desktop tells you while the window is behind others"
            >
              <Toggle
                label="Messages for new songs"
                on={ui.notify}
                onChange={(notify) => ui.set({ notify })}
              />
            </Row>
            <Row title="Begin as the small player" sub="A click brings the whole window back">
              <Toggle
                label="Begin as the small player"
                on={ui.beginSmall}
                onChange={(beginSmall) => ui.set({ beginSmall })}
              />
            </Row>
          </Part>

          <Part name="Discord" also="status presence friends listening activity">
            <Row
              title="Show what you listen to"
              sub="Friends see the song, its cover and how far it is, while Discord is open here"
            >
              <Toggle
                label="Show what you listen to"
                on={ui.discord}
                onChange={(discord) => ui.set({ discord })}
              />
            </Row>
            {ui.discord && (
              <Row
                title="Spotify shows up there too?"
                sub="That comes from your Spotify account. Switch its status off in Discord, under Connections"
              />
            )}
          </Part>

          {canOverlay && <OverlayRows name="Overlay for games" also="ingame hotkey fullscreen" />}

          <Part name="Bring in and give away" also="import export share">
            <Row
              title="Playlists, themes, extensions"
              sub="As a link, a file, or a code for a chat"
            >
              <span className="set-two">
                <Button onClick={() => ui.set({ hub: "in" })}>Bring in</Button>
                <Button onClick={() => ui.set({ hub: "out" })}>Give away</Button>
              </span>
            </Row>
            <Row title="Backup" sub="Everything of yours in one file, without logins">
              <Button onClick={() => void giveBackup()}>Save</Button>
            </Row>
          </Part>

          <Part name="Extensions" also="plugins addons">
            <Row
              title="Small programs"
              sub={
                extended
                  ? `${count(extended, "extension")} at work`
                  : "Notes for songs, a diary, moving pictures, or your own"
              }
            >
              <Button onClick={() => go({ at: "extensions" })}>Open</Button>
            </Row>
          </Part>

          <Part name="Help and about" also="version licence notice shortcuts">
            <Row title="Help" sub="Every shortcut, and how things work">
              <Button onClick={() => go({ at: "help" })}>Open</Button>
            </Row>
            <Row
              title="The first start again"
              sub="Goes through everything once more. What you have stays"
            >
              <Button onClick={() => go({ at: "connect" })}>Begin</Button>
            </Row>
            <Block about="zoundtrack version notice disclaimer risk links homepage website github source code problem zsync.eu zlogic.eu theholyonez">
              <div className="about-box">
                <img src={logo} alt="" width={76} height={76} />
                <div>
                  <b>Zoundtrack 0.2.0</b>
                  {NOTICE.map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                  <AboutLinks />
                </div>
              </div>
            </Block>
          </Part>
        </Guided>
      )}
    </Page>
  );
}
