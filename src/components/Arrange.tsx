import {
  ArrowCounterClockwiseIcon,
  DotsSixVerticalIcon,
  EyeIcon,
  EyeSlashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Reorder, useDragControls } from "motion/react";
import { type CSSProperties, useEffect, useRef } from "react";
import { LOCKED, type Part, USUAL, WIDE } from "@/lib/layout";
import { go, useNav } from "@/lib/nav";
import { useUi } from "@/lib/ui";
import { arranged, type Thing, useLayout, useThings } from "./arranged";

type One = Thing & { off?: boolean };

function Row({ thing, list, part }: { thing: One; list: One[]; part: Part }) {
  const drag = useDragControls();
  const locked = LOCKED.has(thing.id);
  const at = list.indexOf(thing);
  const move = (to: number) => {
    if (to < 0 || to >= list.length) return;
    const next = list.toSpliced(at, 1);
    arranged.set(part, next.toSpliced(to, 0, thing));
  };
  return (
    <Reorder.Item
      value={thing.id}
      dragListener={false}
      dragControls={drag}
      className="arr-i"
      data-off={thing.off || undefined}
      transition={{ type: "spring", duration: 0.32, bounce: 0.1 }}
    >
      <button
        type="button"
        className="arr-grip"
        aria-label={`Move ${thing.name}, with the arrow keys too`}
        onPointerDown={(e) => drag.start(e)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          move(at + (e.key === "ArrowUp" ? -1 : 1));
        }}
      >
        <DotsSixVerticalIcon size={17} />
      </button>
      {thing.icon(18)}
      <span>{thing.name}</span>
      <button
        type="button"
        className="mk-small"
        disabled={locked}
        aria-pressed={!thing.off}
        aria-label={thing.off ? `Show ${thing.name}` : `Hide ${thing.name}`}
        title={locked ? "This one always stays" : thing.off ? "Show" : "Hide"}
        onClick={() =>
          arranged.set(
            part,
            list.map((t) => (t === thing ? { ...t, off: !t.off } : t)),
          )
        }
      >
        {thing.off ? <EyeSlashIcon size={17} /> : <EyeIcon size={17} />}
      </button>
    </Reorder.Item>
  );
}

function List({ part, title, about }: { part: Part; title: string; about: string }) {
  const list = useThings(part);
  const own = useUi((s) => s.layout[part] !== null);
  return (
    <section>
      <header>
        <h3>{title}</h3>
        {own && (
          <button
            type="button"
            className="mk-small"
            aria-label={`${title}: back to the usual order`}
            title="Back to the usual order"
            onClick={() => arranged.reset(part)}
          >
            <ArrowCounterClockwiseIcon size={16} />
          </button>
        )}
      </header>
      <p className="mk-note">{about}</p>
      <Reorder.Group
        axis="y"
        className="arr"
        values={list.map((t) => t.id)}
        onReorder={(ids) =>
          arranged.set(
            part,
            ids.flatMap((id) => list.find((t) => t.id === id) ?? []),
          )
        }
      >
        {list.map((thing) => (
          <Row key={thing.id} thing={thing} list={list} part={part} />
        ))}
      </Reorder.Group>
    </section>
  );
}

function Side() {
  const layout = useLayout();
  const open = useUi((s) => s.side !== null);
  const wide = layout.wide ?? 304;
  return (
    <section>
      <header>
        <h3>Pane next to the page</h3>
        <span className="mk-choice" role="radiogroup" aria-label="Where the pane stands">
          {(["left", "right"] as const).map((side) => (
            <button
              key={side}
              type="button"
              role="radio"
              aria-checked={(layout.side ?? "right") === side}
              onClick={() => arranged.side(side)}
            >
              {side === "left" ? "Left" : "Right"}
            </button>
          ))}
        </span>
      </header>
      <label className="mk-line">
        <span>Width</span>
        <input
          type="range"
          min={WIDE.min}
          max={WIDE.max}
          value={wide}
          style={
            { "--at": `${((wide - WIDE.min) / (WIDE.max - WIDE.min)) * 100}%` } as CSSProperties
          }
          onChange={(e) => {
            if (!open) useUi.setState({ side: "now" });
            arranged.wide(Number(e.target.value));
          }}
        />
        <output>{wide} px</output>
      </label>
      <p className="mk-note">You can also pull at the edge of the pane itself.</p>
    </section>
  );
}

const close = () => useUi.setState({ arranging: false });

export function Arrange() {
  const open = useUi((s) => s.arranging);
  const layout = useUi((s) => s.layout);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const press = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [open]);
  if (!open) return null;
  const home = useNav.getState().trail[useNav.getState().here].at === "home";
  return (
    <aside ref={box} className="maker arrange" aria-label="Arrange the window" tabIndex={-1}>
      <header>
        <h2>Arrange</h2>
        <button type="button" className="mk-small" aria-label="Close (Esc)" onClick={close}>
          <XIcon size={17} />
        </button>
      </header>
      <div className="maker-in">
        {!home && (
          <button type="button" className="arr-home" onClick={() => go({ at: "home" })}>
            Go home to see it change
          </button>
        )}
        <List part="home" title="Home" about="Drag to move, press the eye to hide." />
        <List
          part="places"
          title="Navigation"
          about="Keys 1 to 9 open them in this order. The settings always stay."
        />
        <List part="tools" title="Buttons of the player" about="They move in every theme." />
        <Side />
      </div>
      <footer>
        <button
          type="button"
          className="arr-reset"
          disabled={layout === USUAL || Object.values(layout).every((v) => v === null)}
          onClick={() => arranged.reset()}
        >
          Put everything back
        </button>
        <button type="button" onClick={close}>
          Done
        </button>
      </footer>
    </aside>
  );
}
