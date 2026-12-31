import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { type CSSProperties, useRef, useState } from "react";
import { type Box, type Frame, PARTS, tracks } from "@/lib/frame";
import { addBox, addTrack, dropTrack, paint, resize, setBox } from "@/lib/frame-edit";
import { toast } from "@/lib/ui";
import { menuAt } from "./ui";

const COLORS = [
  "#ff9d7a",
  "#8fd3ff",
  "#c9a6ff",
  "#a6e39b",
  "#ffd76a",
  "#ff9ec7",
  "#8ee6d6",
  "#d0cbd6",
];

function Sizes({
  frame,
  way,
  onChange,
}: {
  frame: Frame;
  way: "columns" | "rows";
  onChange: (f: Frame | null) => void;
}) {
  const sizes = tracks(frame[way]);
  return (
    <div className="fe-sizes">
      <span>{way === "columns" ? "Columns" : "Rows"}</span>
      {sizes.map((size, i) => (
        <span key={`${i} ${size}`}>
          <input
            aria-label={`Size of ${way === "columns" ? "column" : "row"} ${i + 1}`}
            defaultValue={size}
            onBlur={(e) =>
              e.target.value !== size && onChange(resize(frame, way, i, e.target.value))
            }
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          {sizes.length > 1 && (
            <button
              type="button"
              aria-label={`Remove ${way === "columns" ? "column" : "row"} ${i + 1}`}
              onClick={() => onChange(dropTrack(frame, way, i))}
            >
              <XIcon size={10} weight="bold" />
            </button>
          )}
        </span>
      ))}
      <button type="button" aria-label="Add one" onClick={() => onChange(addTrack(frame, way))}>
        <PlusIcon size={13} />
      </button>
    </div>
  );
}

function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="fe-pick">
      <span>{label}</span>
      <span className="mk-choice" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === value}
            onClick={() => onChange(v)}
          >
            {text}
          </button>
        ))}
      </span>
    </div>
  );
}

export function FrameEditor({ frame, onChange }: { frame: Frame; onChange: (f: Frame) => void }) {
  const names = Object.keys(frame.boxes);
  const [chosen, setChosen] = useState(names[0]);
  const [mark, setMark] = useState<[number, number, number, number] | null>(null);
  const from = useRef<[number, number] | null>(null);
  const name = names.includes(chosen) ? chosen : names[0];
  const box: Box = frame.boxes[name];
  const grid = frame.areas.map((l) => l.split(" "));
  const put = (next: Frame | null) => {
    if (next) onChange(next);
    else toast("That does not work here. The page needs a place, and every box is one rectangle.");
  };
  const color = (n: string) => COLORS[names.indexOf(n) % COLORS.length];
  const cell = (e: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    const at = (v: number, all: number) => Math.min(all - 1, Math.max(0, Math.floor(v * all)));
    return [
      at((e.clientX - r.left) / r.width, grid[0].length),
      at((e.clientY - r.top) / r.height, grid.length),
    ] as [number, number];
  };
  const parts = box.parts;
  const move = (i: number, to: number) => {
    if (to < 0 || to >= parts.length) return;
    put(setBox(frame, name, { parts: parts.with(i, parts[to]).with(to, parts[i]) }));
  };
  return (
    <div className="fe">
      <div
        className="fe-grid"
        style={{ "--c": grid[0].length, "--r": grid.length } as CSSProperties}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = cell(e);
        }}
        onPointerMove={(e) => {
          if (!from.current) return;
          const [x, y] = cell(e);
          const [a, b] = from.current;
          setMark(
            a === x && b === y
              ? null
              : [Math.min(a, x), Math.min(b, y), Math.max(a, x), Math.max(b, y)],
          );
        }}
        onPointerUp={(e) => {
          const start = from.current;
          from.current = null;
          setMark(null);
          if (!start) return;
          const [x, y] = cell(e);
          if (start[0] !== x || start[1] !== y) return put(paint(frame, name, start, [x, y]));
          const here = grid[y][x];
          if (here === ".") put(paint(frame, name, [x, y], [x, y]));
          else setChosen(here);
        }}
      >
        {names.map((n) => {
          const at = grid.flatMap((r, y) => r.flatMap((c, x) => (c === n ? [[x, y]] : [])));
          const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
          return (
            <i
              key={n}
              data-on={n === name || undefined}
              style={
                {
                  gridColumn: `${Math.min(...xs) + 1} / ${Math.max(...xs) + 2}`,
                  gridRow: `${Math.min(...ys) + 1} / ${Math.max(...ys) + 2}`,
                  "--mine": color(n),
                } as CSSProperties
              }
            >
              {frame.boxes[n].parts.map((p) => PARTS[p] ?? p.replace(/^\w+:/, "")).join(", ") ||
                "Empty"}
            </i>
          );
        })}
        {mark && (
          <b
            style={{
              gridColumn: `${mark[0] + 1} / ${mark[2] + 2}`,
              gridRow: `${mark[1] + 1} / ${mark[3] + 2}`,
            }}
          />
        )}
      </div>
      <Sizes frame={frame} way="columns" onChange={put} />
      <Sizes frame={frame} way="rows" onChange={put} />
      <div className="fe-boxes" role="radiogroup" aria-label="Box">
        {names.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === name}
            style={{ "--mine": color(n) } as CSSProperties}
            onClick={() => setChosen(n)}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          aria-label="Add a box"
          onClick={() => {
            const made = addBox(frame);
            if (!made) return put(null);
            onChange(made[0]);
            setChosen(made[1]);
          }}
        >
          <PlusIcon size={14} />
        </button>
      </div>
      <ul className="fe-parts">
        {parts.map((p, i) => (
          <li key={`${p} ${i}`}>
            <span>
              {PARTS[p] ?? p.replace(/^text:/, "“").replace(/$/, p.startsWith("text:") ? "”" : "")}
            </span>
            <button
              type="button"
              aria-label="Further to the front"
              disabled={!i}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUpIcon size={13} />
            </button>
            <button
              type="button"
              aria-label="Further to the back"
              disabled={i === parts.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDownIcon size={13} />
            </button>
            <button
              type="button"
              aria-label="Take it out"
              onClick={() => put(setBox(frame, name, { parts: parts.toSpliced(i, 1) }))}
            >
              <XIcon size={13} />
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            className="fe-add"
            onClick={menuAt(() =>
              Object.entries(PARTS)
                .filter(
                  ([p]) =>
                    p !== "page" &&
                    !(p === "side" && JSON.stringify(frame.boxes).includes('"side"')),
                )
                .map(([p, text]) => ({
                  icon: <PlusIcon size={14} />,
                  text,
                  run: () => put(setBox(frame, name, { parts: [...parts, p] })),
                })),
            )}
          >
            <PlusIcon size={14} />
            Put something in
          </button>
        </li>
      </ul>
      <Pick
        label="Parts stand"
        value={box.way}
        options={[
          ["row", "In a row"],
          ["column", "In a column"],
        ]}
        onChange={(way) => put(setBox(frame, name, { way }))}
      />
      <Pick
        label="From"
        value={box.align}
        options={[
          ["start", "Start"],
          ["center", "Middle"],
          ["end", "End"],
          ["between", "Spread"],
        ]}
        onChange={(align) => put(setBox(frame, name, { align }))}
      />
      <Pick
        label="Ground"
        value={box.look}
        options={[
          ["bare", "None"],
          ["pane", "Pane"],
          ["solid", "Solid"],
          ["color", "Color"],
        ]}
        onChange={(look) => put(setBox(frame, name, { look }))}
      />
    </div>
  );
}
