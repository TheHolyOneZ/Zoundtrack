import {
  FolderPlusIcon,
  type Icon,
  ListPlusIcon,
  PlayIcon,
  PlaylistIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { count } from "@/lib/format";
import { ADDONS, bringFile } from "@/lib/hub";
import { go, useNav, useRoute } from "@/lib/nav";
import { addFiles, makeList, scan, useOwn } from "@/lib/own";
import { usePlayer } from "@/lib/player";
import { putInto } from "@/lib/shelf";
import { outline, Wanderer } from "@/lib/slime";
import { calm } from "@/lib/stick";
import { toast, useUi } from "@/lib/ui";
import { inApp } from "@/lib/window";
import { nameNext } from "@/screens/Lists";

type Goal = "play" | "add" | "new" | { list: string };

function nameOf(paths: string[]) {
  const last = paths.length === 1 ? (paths[0].split(/[\\/]/).filter(Boolean).pop() ?? "") : "";
  return /\.[a-z0-9]{2,4}$/i.test(last) ? "" : last;
}

const busy = { now: false };
export async function bring(paths: string[], goal: Goal, tell: (part: number) => void = () => {}) {
  if (!paths.length || busy.now) return;
  busy.now = true;
  try {
    const { found, left_out } = await scan(paths, (done, all) => tell(all ? done / all : 0));
    const kind = left_out.filter((l) => l.why === "kind").length;
    const broken = left_out.length - kind;
    const why = [
      kind && `${count(kind, "file")} of a kind that cannot be played yet`,
      broken && `${count(broken, "broken file")}`,
    ].filter(Boolean);
    if (why.length) toast(`Left out: ${why.join(" and ")}`);
    if (!found.length) {
      if (!left_out.length) toast("There is no music in there");
      return;
    }
    const { songs, fresh } = addFiles(found);
    if (goal === "play") {
      usePlayer.getState().play(songs, 0, false);
      toast(`${count(songs.length, "song")}, also in your files now`);
    } else if (goal === "add") {
      if (!fresh) toast("You have all of these already");
      useUi.getState().set({ keeping: { songs, fresh: true } });
    } else if (goal === "new") {
      const name = nameOf(paths);
      const id = makeList(name || "New playlist", songs);
      if (!name) nameNext(id);
      go({ at: "own", id });
      toast(`${name || "Your playlist"} has ${count(songs.length, "song")}`);
    } else await putInto(goal.list, songs);
  } catch {
    toast("These files could not be read");
  } finally {
    busy.now = false;
  }
}

interface Over {
  paths: string[];
  part?: number;
}

export function Drop() {
  const lists = useOwn((s) => s.lists);
  const [over, setOver] = useState<Over | null>(null);
  const hand = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const skin = useRef<SVGPathElement>(null);
  const bead = useRef<HTMLSpanElement>(null);
  const route = useRoute();
  const open = route.at === "own" ? lists.find((l) => l.id === route.id) : undefined;
  const goals: { goal: Goal; icon: Icon; title: string; sub: string; large?: boolean }[] = [
    ...(open
      ? [
          {
            goal: { list: open.id },
            icon: PlaylistIcon,
            title: open.title,
            sub: "into the open playlist",
            large: true,
          },
        ]
      : []),
    {
      goal: "new",
      icon: PlusIcon,
      title: "New playlist",
      sub: "with these songs",
      large: true,
    },
    {
      goal: "play",
      icon: PlayIcon,
      title: "Play now",
      sub: "and keep them in your files",
      large: true,
    },
    {
      goal: "add",
      icon: FolderPlusIcon,
      title: "Only my files",
      sub: "tags and playlists later",
    },
    ...lists
      .filter((l) => l !== open)
      .slice(0, 5)
      .map((l) => ({
        goal: { list: l.id },
        icon: PlaylistIcon,
        title: l.title,
        sub: count(l.songs.length, "song"),
      })),
  ];
  const goalsRef = useRef(goals);
  goalsRef.current = goals;

  useEffect(() => {
    const at = () => {
      const p = hand.current;
      const el = p && document.elementFromPoint(p.x, p.y)?.closest<HTMLElement>("[data-goal]");
      return el ? goalsRef.current[Number(el.dataset.goal)] : undefined;
    };
    const take = (type: string, paths: string[] | undefined, x = 0, y = 0) => {
      const other = paths?.length ? paths.every((p) => ADDONS.test(p)) : false;
      if (other) {
        if (type === "drop") paths?.forEach((p) => void bringFile(p));
        return;
      }
      if (type === "leave") {
        hand.current = null;
        return setOver((o) => (o?.part === undefined ? null : o));
      }
      hand.current = { x, y };
      if (type === "enter") setOver({ paths: paths ?? [] });
      if (type !== "drop") return;
      const { trail, here } = useNav.getState();
      const page = trail[here];
      const goal = at()?.goal ?? (page.at === "own" ? { list: page.id } : "add");
      setOver({ paths: paths ?? [], part: 0 });
      bring(paths ?? [], goal, (part) => setOver((o) => o && { ...o, part })).finally(() =>
        setOver(null),
      );
    };
    if (!inApp) return;
    const stop = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "leave") return take("leave", undefined);
      const { x, y } = payload.position.toLogical(devicePixelRatio || 1);
      take(payload.type, "paths" in payload ? payload.paths : undefined, x, y);
    });
    return () => {
      stop.then((off) => off());
    };
  }, []);

  const shown = !!over;
  useLayoutEffect(() => {
    const el = box.current;
    if (!shown || !el) return;
    const slime = new Wanderer();
    const places = [...el.querySelectorAll<HTMLElement>("[data-goal]")];
    const measure = () => {
      const r = el.getBoundingClientRect();
      slime.place(
        places.map((p) => {
          const b = p.getBoundingClientRect();
          return {
            x: b.left - r.left + b.width / 2,
            y: b.top - r.top + b.height / 2,
            w: b.width / 2,
            h: b.height / 2,
          };
        }),
      );
    };
    measure();
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const seconds = calm() ? 1 : Math.min(0.06, (now - last) / 1000);
      last = now;
      measure();
      const from = el.getBoundingClientRect();
      slime.move(hand.current && { x: hand.current.x - from.left, y: hand.current.y - from.top });
      slime.step(seconds);
      skin.current?.setAttribute("d", outline(slime.shapes(), 26));
      places.forEach((p, i) => {
        p.toggleAttribute("data-on", i === slime.held);
      });
      if (bead.current && hand.current)
        bead.current.style.transform = `translate(${hand.current.x + 16}px, ${hand.current.y + 14}px)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [shown]);

  if (!over) return null;
  return (
    <div className="drop" role="dialog" aria-label="Drop music here">
      <div ref={box} className="drop-in" data-busy={over.part !== undefined || undefined}>
        <svg className="drop-slime" aria-hidden="true">
          <path ref={skin} />
        </svg>
        <h2>{over.part === undefined ? "Let go where you want it" : "Reading your music"}</h2>
        <div className="drop-goals">
          {goals.map(({ icon: Shape, title, sub, large }, i) => (
            <div
              key={`${title}${i}`}
              className="drop-goal"
              data-goal={i}
              data-large={large || undefined}
            >
              <Shape size={large ? 34 : 22} weight="light" />
              <span>
                <b>{title}</b>
                <small>{sub}</small>
              </span>
            </div>
          ))}
        </div>
        {over.part !== undefined && (
          <div className="load" role="progressbar" aria-label="Reading files">
            <i style={{ transform: `scaleX(${Math.max(0.03, over.part)})` }} />
          </div>
        )}
      </div>
      {over.part === undefined && (
        <span ref={bead} className="drop-count">
          <ListPlusIcon size={15} />
          {over.paths.length > 1
            ? count(over.paths.length, "item")
            : nameOf(over.paths) || over.paths[0]?.split(/[\\/]/).pop()}
        </span>
      )}
    </div>
  );
}
