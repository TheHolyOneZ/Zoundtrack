import { CaretDownIcon, CheckIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { type ReactNode, useMemo, useState } from "react";
import { count } from "@/lib/format";
import { useHistory } from "@/lib/history";
import { useLiked } from "@/lib/liked";
import {
  deleteMix,
  explain,
  fill,
  isOwn,
  type Mix,
  NO_END,
  ORDERS,
  type Order,
  type Rule,
  saveMix,
  span,
} from "@/lib/mixes";
import { names } from "@/lib/names";
import { go } from "@/lib/nav";
import type { Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { Cover } from "./Cover";
import { Button, Field, IconButton, MenuButton } from "./ui";

const YEAR = new Date().getFullYear();
const KINDS: [Rule["by"], string, Rule][] = [
  ["year", "Album from", { by: "year", from: 1990, to: 1999 }],
  ["artist", "Artist", { by: "artist", has: "" }],
  ["length", "Length", { by: "length", from: 0, to: 3 }],
  ["liked", "Liked in the last", { by: "liked", days: 90 }],
  ["likedBefore", "Liked longer ago than", { by: "likedBefore", days: 365 }],
  ["heard", "Played at least", { by: "heard", times: 3, days: 30 }],
  ["unheard", "Not played for", { by: "unheard", days: 90 }],
  ["tag", "Tagged", { by: "tag", has: "" }],
];
const SPANS = [7, 14, 30, 90, 180, 365, 730, 1825];
const plain = (days: number) => span(days).replace(/^a /, "1 ");

export function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <MenuButton
      items={() =>
        options.map(([id, text]) => ({
          icon: <CheckIcon size={15} style={{ opacity: id === value ? 1 : 0 }} />,
          text,
          run: () => onChange(id),
        }))
      }
    >
      <Button className="pick" aria-label={label}>
        <span>{options.find(([id]) => id === value)?.[1] ?? String(value)}</span>
        <CaretDownIcon size={12} />
      </Button>
    </MenuButton>
  );
}

function Amount({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <span className="field-line amount">
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={text ?? value}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => {
          if (text) onChange(Math.min(max, Math.max(min, Number(text) || min)));
          setText(null);
        }}
      />
    </span>
  );
}

function Details({ rule, onChange }: { rule: Rule; onChange: (rule: Rule) => void }): ReactNode {
  const days = (label: string, r: Extract<Rule, { days: number }>) => (
    <Pick
      label={label}
      value={r.days}
      options={SPANS.map((d) => [d, plain(d)])}
      onChange={(d) => onChange({ ...r, days: d })}
    />
  );
  switch (rule.by) {
    case "artist":
      return (
        <Field
          label="Name of the artist"
          placeholder="Name, or a part of it"
          value={rule.has}
          onChange={(has) => onChange({ ...rule, has })}
        />
      );
    case "tag":
      return (
        <Field
          label="Tag"
          placeholder="One of your tags"
          value={rule.has}
          onChange={(has) => onChange({ ...rule, has })}
        />
      );
    case "year":
      return (
        <>
          <Amount
            label="First year"
            min={1900}
            max={YEAR}
            value={rule.from}
            onChange={(from) => onChange({ ...rule, from, to: Math.max(from, rule.to) })}
          />
          to
          <Amount
            label="Last year"
            min={1900}
            max={YEAR}
            value={Math.min(rule.to, YEAR)}
            onChange={(to) => onChange({ ...rule, to, from: Math.min(to, rule.from) })}
          />
        </>
      );
    case "length": {
      const longer = rule.to >= NO_END;
      const minutes = longer ? rule.from : rule.to;
      const put = (more: boolean, n: number) =>
        onChange({ by: "length", from: more ? n : 0, to: more ? NO_END : n });
      return (
        <>
          <Pick
            label="Shorter or longer"
            value={longer ? "longer" : "shorter"}
            options={[
              ["shorter", "shorter than"],
              ["longer", "longer than"],
            ]}
            onChange={(v) => put(v === "longer", minutes)}
          />
          <Amount
            label="Minutes"
            min={0.5}
            max={60}
            step={0.5}
            value={minutes}
            onChange={(n) => put(longer, n)}
          />
          min
        </>
      );
    }
    case "heard":
      return (
        <>
          <Amount
            label="Times"
            min={1}
            max={99}
            value={rule.times}
            onChange={(times) => onChange({ ...rule, times })}
          />
          times in
          {days("Time", rule)}
        </>
      );
    default:
      return days("Time", rule);
  }
}

function Preview({ mix, liked }: { mix: Mix; liked: Song[] | null }) {
  const plays = useHistory((s) => s.plays);
  const fits = useMemo(
    () => (liked ? fill({ ...mix, most: Number.POSITIVE_INFINITY }, liked, plays, Date.now()) : []),
    [mix, liked, plays],
  );
  const taken = Math.min(fits.length, mix.most);
  return (
    <aside className="mix-side" aria-live="polite">
      <strong>{taken}</strong>
      <p>
        {fits.length > mix.most
          ? `of ${count(fits.length, "song")} that fit`
          : `${fits.length === 1 ? "song fits" : "songs fit"}, out of ${liked?.length.toLocaleString("en") ?? 0} you like`}
      </p>
      <ul>
        {fits.slice(0, 6).map((song) => (
          <li key={song.id}>
            <Cover src={song.album.cover} size={34} />
            <span>
              <b>{song.title}</b>
              <small>{names(song.artists)}</small>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function MixEditor({ mix: from }: { mix: Mix }) {
  const own = isOwn(from.id);
  const fresh = from.id === "new-mix";
  const [mix, setMix] = useState<Mix>(
    own || fresh ? from : { ...from, title: `${from.title}, my way` },
  );
  const loaded = useLiked();
  const change = (values: Partial<Mix>) => setMix((m) => ({ ...m, ...values }));
  const close = () => useUi.getState().set({ mixing: null });
  const put = (i: number, rule: Rule) => change({ rules: mix.rules.with(i, rule) });
  const open = KINDS.filter(([by]) => !mix.rules.some((r) => r.by === by));
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            className="search mix glass-live"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              if (!fresh) e.preventDefault();
            }}
          >
            <Dialog.Title className="sr-only">Rules of the mix</Dialog.Title>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const kept = saveMix({ ...mix, title: mix.title.trim() || explain(mix) });
                close();
                go({ at: "mix", id: kept.id });
              }}
            >
              <div className="search-field">
                <input
                  aria-label="Name of the mix"
                  placeholder="Name of your mix"
                  value={mix.title}
                  maxLength={80}
                  spellCheck={false}
                  onChange={(e) => change({ title: e.target.value })}
                />
                <IconButton size="sm" label="Close" tip="bottom" onClick={close}>
                  <XIcon size={16} />
                </IconButton>
              </div>
              <div className="search-main">
                <div className="mix-rules">
                  <h3>{mix.rules.length ? "Songs you like, and" : "All songs you like"}</h3>
                  {mix.rules.map((rule, i) => (
                    <div key={rule.by} className="mix-rule">
                      <Pick
                        label="Kind of rule"
                        value={rule.by}
                        options={KINDS.filter(
                          ([by]) => by === rule.by || open.some(([o]) => o === by),
                        ).map(([by, text]) => [by, text])}
                        onChange={(by) => {
                          const other = KINDS.find(([k]) => k === by);
                          if (other && by !== rule.by) put(i, other[2]);
                        }}
                      />
                      <Details rule={rule} onChange={(r) => put(i, r)} />
                      <IconButton
                        size="sm"
                        label="Remove this rule"
                        onClick={() => change({ rules: mix.rules.filter((_, k) => k !== i) })}
                      >
                        <XIcon size={14} />
                      </IconButton>
                    </div>
                  ))}
                  {open.length > 0 && (
                    <MenuButton
                      items={() =>
                        open.map(([, text, rule]) => ({
                          icon: <PlusIcon size={15} />,
                          text,
                          run: () => change({ rules: [...mix.rules, rule] }),
                        }))
                      }
                    >
                      <Button kind="quiet" className="mix-add">
                        <PlusIcon size={15} />
                        Add a rule
                      </Button>
                    </MenuButton>
                  )}
                  <h3>Order</h3>
                  <div className="mix-rule">
                    <Pick<Order>
                      label="Order"
                      value={mix.order}
                      options={Object.entries(ORDERS) as [Order, string][]}
                      onChange={(order) => change({ order })}
                    />
                    at most
                    <Amount
                      label="Number of songs"
                      min={5}
                      max={1000}
                      step={5}
                      value={mix.most}
                      onChange={(most) => change({ most: Math.round(most) })}
                    />
                    songs
                  </div>
                </div>
                <Preview mix={mix} liked={loaded.is === "ready" ? loaded.data : null} />
              </div>
              <footer className="mix-foot">
                {own && (
                  <Button
                    kind="quiet"
                    onClick={() => {
                      deleteMix(from.id);
                      close();
                      toast(`Deleted ${from.title}. Your songs are still there.`);
                    }}
                  >
                    <TrashIcon size={16} />
                    Delete
                  </Button>
                )}
                {!own && !fresh && (
                  <p>This makes a mix of your own. “{from.title}” stays as it is.</p>
                )}
                <Button kind="quiet" className="ml-auto" onClick={close}>
                  Cancel
                </Button>
                <Button kind="main" type="submit">
                  {own ? "Save" : "Make this mix"}
                </Button>
              </footer>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
