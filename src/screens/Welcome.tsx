import { AnimatePresence, motion } from "motion/react";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toasts } from "@/components/Toasts";
import { TopBar } from "@/components/TopBar";
import { Disc, type Track, type View } from "@/components/welcome/Disc";
import { type Way, WayTo } from "@/components/welcome/parts";
import {
  ByLink,
  DiscordStep,
  End,
  Files,
  Games,
  Hello,
  LookStep,
  Spotify,
  Stay,
  Web,
  What,
} from "@/components/welcome/Steps";
import { hasLibrary, useAccount } from "@/lib/account";
import { flag } from "@/lib/flags";
import { useNav } from "@/lib/nav";
import { canOverlay } from "@/lib/overlay";
import { useOwn } from "@/lib/own";
import { calm } from "@/lib/stick";
import { useUi } from "@/lib/ui";
import {
  BEGIN,
  lightOf,
  PICKS,
  type PickId,
  pickOf,
  placesOf,
  type Welcome as State,
  type StepId,
  stepsOf,
} from "@/lib/welcome";
import { useMaximized } from "@/lib/window";

const VIEWS: Record<StepId, View> = {
  hello: { x: 0.62, y: -0.4, radius: 1.3, tilt: 57, roll: -22 },
  what: { x: 0.68, y: -0.05, radius: 0.98, tilt: 34, roll: -16 },
  spotify: { x: 0.9, y: -0.3, radius: 1.5, tilt: 52, roll: -26 },
  youtube: { x: 0.94, y: 0.22, radius: 1.52, tilt: 47, roll: 20 },
  soundcloud: { x: 0.98, y: -0.12, radius: 1.68, tilt: 56, roll: -8 },
  files: { x: 1.02, y: 0.12, radius: 1.8, tilt: 50, roll: 27 },
  links: { x: 1, y: -0.24, radius: 1.86, tilt: 48, roll: -34 },
  look: { x: 1.02, y: 0, radius: 1, tilt: 22, roll: -12 },
  games: { x: 0.8, y: -0.34, radius: 1.26, tilt: 63, roll: 15 },
  discord: { x: 0.96, y: -0.08, radius: 1.44, tilt: 54, roll: 24 },
  stay: { x: 0.88, y: 0.26, radius: 1.34, tilt: 46, roll: -24 },
  end: { x: 0.55, y: 0, radius: 0.74, tilt: 0, roll: 0 },
};
const LIGHTS = PICKS.map((p) => lightOf(p.color));
const NAMES: Partial<Record<StepId, string>> = {
  what: "Music",
  look: "Look",
  games: "Games",
  discord: "Discord",
  stay: "Start",
  end: "Ready",
};
const nameOf = (step: StepId) => NAMES[step] ?? pickOf(step as PickId)?.name ?? "";

const atConnect = () => {
  const { trail, here } = useNav.getState();
  return trail[here].at === "connect";
};

function fromNow(): State {
  const { web, places } = useUi.getState();
  const { is, known } = useAccount.getState();
  const inside = known && hasLibrary(is);
  const { watched } = useOwn.getState();
  const picks: PickId[] = [
    ...(inside ? (["spotify"] as const) : []),
    ...(web ? places.filter((p) => p !== "spotify") : []),
    ...(watched.length ? (["files"] as const) : []),
  ];
  return { ...BEGIN, picks, done: picks, premium: inside || undefined };
}

export function Welcome() {
  const kept = useUi((s) => s.welcome);
  const accepted = useUi((s) => s.accepted);
  const maximized = useMaximized();
  const [now, setNow] = useState<State>(() => {
    const step = flag("step") as StepId | null;
    const picks = (flag("picks")?.split(",").filter(Boolean) ?? []) as PickId[];
    if (step) {
      const at = stepsOf(picks, true).indexOf(step);
      const done = picks.filter((p) => stepsOf(picks, true).indexOf(p) < at);
      const premium = { yes: true, no: false }[flag("premium") ?? ""];
      const voice = (flag("voice") ?? undefined) as State["voice"];
      return { ...BEGIN, picks, at: step, done, premium, voice };
    }
    return kept ?? { ...fromNow(), at: "hello" };
  });
  const [back, setBack] = useState(false);
  const [peek, setPeek] = useState<PickId | null>(null);
  const [leaving, setLeaving] = useState(false);
  const words = useRef<HTMLDivElement>(null);
  const steps = useMemo(() => stepsOf(now.picks, canOverlay || flag("step") !== null), [now.picks]);

  const change = useCallback(
    (more: Partial<State>) =>
      setNow((old) => {
        const next = { ...old, ...more };
        if (next.at !== "hello") useUi.setState({ welcome: next });
        return next;
      }),
    [],
  );
  const goTo = (at: StepId, more: Partial<State> = {}) => {
    setBack(steps.indexOf(at) < steps.indexOf(now.at));
    setPeek(null);
    change({ ...more, at });
  };
  const next = (done = false) => {
    const pick = PICKS.find((p) => p.id === now.at)?.id;
    const others = now.done.filter((p) => p !== pick);
    const at = steps[Math.min(steps.length - 1, steps.indexOf(now.at) + 1)];
    goTo(at, pick ? { done: done ? [...others, pick] : others } : {});
  };
  const before = () => goTo(steps[Math.max(0, steps.indexOf(now.at) - 1)]);

  useEffect(() => {
    if (now.at !== "end") return;
    const { picks, done, voice } = now;
    const real = picks.filter((p) => done.includes(p));
    const places = placesOf(real, real.includes("spotify") ? voice : undefined);
    const web = places.some((p) => p !== "spotify");
    const { web: old } = useUi.getState();
    useUi.setState({ places, web: web || (old === null ? null : false), passing: true });
    if (atConnect()) useNav.getState().replace({ at: "home" });
  }, [now]);

  const enter = () => setLeaving(true);
  const gone = useCallback(() => {
    useUi.setState({ passing: false, welcome: null });
    if (atConnect()) useNav.getState().replace({ at: "home" });
  }, []);

  const keys = useRef({ before, now, leaving });
  keys.current = { before, now, leaving };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const { before, now, leaving } = keys.current;
      if (leaving) return e.preventDefault();
      const on = e.target instanceof Element ? e.target : document.body;
      if (e.key === "Escape" && now.at !== "hello") {
        const own = words.current?.querySelector<HTMLElement>(".welcome-back");
        return own ? own.click() : before();
      }
      if (e.key !== "Enter" || on.closest("button, input, summary, a")) return;
      words.current?.querySelector<HTMLElement>("[data-go]:not(:disabled)")?.click();
    };
    const side = (e: globalThis.MouseEvent) => {
      if (e.button === 3 && keys.current.now.at !== "hello") keys.current.before();
    };
    addEventListener("keydown", press);
    addEventListener("mouseup", side);
    return () => {
      removeEventListener("keydown", press);
      removeEventListener("mouseup", side);
    };
  }, []);

  const is = useAccount((s) => s.is);
  const part =
    now.at === "spotify"
      ? `${now.premium} ${now.voice} ${is === "browser" || is === "free" ? is : hasLibrary(is)}`
      : "";
  const key = `${now.at} ${part}`;
  const way = useMemo<Way>(() => ({ next, back: before, key }), [now, steps, key]);

  const tracks: Track[] = PICKS.map((p, i) => {
    const on = now.picks.includes(p.id);
    const here = now.at === p.id;
    const some = PICKS.some((x) => x.id === now.at);
    const lamp = on ? (here ? 1.35 : some ? 0.34 : 1) : peek === p.id ? 0.45 : 0;
    return { color: LIGHTS[i], on, lamp, done: now.done.includes(p.id) };
  });
  const printed = PICKS.filter((p) => now.picks.includes(p.id)).map((p) => p.name);
  const view = VIEWS[now.at];
  const shift = back ? -1 : 1;

  return (
    <div
      className="first"
      data-max={maximized || undefined}
      data-leaving={leaving || undefined}
      data-back={back || undefined}
      data-calm={calm() || undefined}
    >
      <Disc view={view} tracks={tracks} names={printed} leaving={leaving} onGone={gone} />
      <TopBar bare />
      <main ref={words} className="welcome-words">
        <WayTo.Provider value={way}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key={key}
              className="welcome-step"
              exit={
                calm()
                  ? { opacity: 0, transition: { duration: 0.08 } }
                  : {
                      opacity: 0,
                      y: -18 * shift,
                      transition: { duration: 0.16, ease: [0.23, 1, 0.32, 1] },
                    }
              }
            >
              <StepNow
                now={now}
                set={change}
                again={accepted}
                onPeek={setPeek}
                onStart={() => {
                  useUi.setState({ accepted: true });
                  goTo("what");
                }}
                onLeave={gone}
                onEnter={enter}
              />
            </motion.section>
          </AnimatePresence>
        </WayTo.Provider>
      </main>
      {now.at !== "hello" && (
        <nav className="welcome-track" aria-label="Steps" data-many={steps.length > 7 || undefined}>
          {steps.slice(1).map((s) => {
            const pick = PICKS.find((p) => p.id === s);
            const past = steps.indexOf(s) < steps.indexOf(now.at);
            return (
              <button
                key={s}
                type="button"
                aria-current={s === now.at ? "step" : undefined}
                data-past={past || undefined}
                style={{ "--hue": pick?.color ?? "#f4f2f5" } as CSSProperties}
                onClick={() => goTo(s)}
              >
                <i />
                <span>{nameOf(s)}</span>
              </button>
            );
          })}
        </nav>
      )}
      <Toasts />
    </div>
  );
}

function StepNow({
  now,
  set,
  again,
  onPeek,
  onStart,
  onLeave,
  onEnter,
}: {
  now: State;
  set: (more: Partial<State>) => void;
  again: boolean;
  onPeek: (id: PickId | null) => void;
  onStart: () => void;
  onLeave: () => void;
  onEnter: () => void;
}) {
  switch (now.at) {
    case "hello":
      return <Hello again={again} onStart={onStart} onLeave={onLeave} />;
    case "what":
      return <What picks={now.picks} onPicks={(picks) => set({ picks })} onPeek={onPeek} />;
    case "spotify":
      return <Spotify now={now} set={set} />;
    case "youtube":
    case "soundcloud":
      return <Web key={now.at} place={now.at} agreed={now.done.includes(now.at)} />;
    case "files":
      return <Files />;
    case "links":
      return <ByLink />;
    case "look":
      return <LookStep />;
    case "games":
      return <Games />;
    case "discord":
      return <DiscordStep />;
    case "stay":
      return <Stay />;
    case "end":
      return <End now={now} onEnter={onEnter} />;
  }
}
