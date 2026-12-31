import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { ACTIONS, type Action, keyFor, setKey } from "@/lib/actions";
import { comboOf, keysOf, say } from "@/lib/combo";
import { toast, useUi } from "@/lib/ui";
import { useLooking } from "./Guided";
import { IconButton } from "./ui";

const TAKEN = new Set(["Tab", "Shift+Tab", "Enter", "F2", "Ctrl+C", "Ctrl+V"]);
const GROUPS = ["Music", "Window", "Lists", "Go to"] as const;

function Keys({ combo }: { combo: string }) {
  if (!combo) return <span className="keys-none">None</span>;
  return keysOf(combo).map((k) => <kbd key={k}>{k}</kbd>);
}

function Row({ action, asking, onAsk }: { action: Action; asking: boolean; onAsk: () => void }) {
  const own = useUi((s) => s.keys);
  const combo = keyFor(action, own);
  return (
    <div>
      <dt>
        <button
          type="button"
          className="keys-set"
          data-asking={asking || undefined}
          aria-label={`${action.name}: ${combo ? say(combo) : "no keys"}. Press to change.`}
          onClick={onAsk}
        >
          {asking ? "Press the new keys" : <Keys combo={combo} />}
        </button>
      </dt>
      <dd>{action.name}</dd>
      {own[action.id] !== undefined && (
        <IconButton
          size="sm"
          label="Usual keys again"
          onClick={() => {
            const before = setKey(action.id, action.key);
            if (before) toast(`“${before.name}” has no keys now`);
          }}
        >
          <ArrowCounterClockwiseIcon size={15} />
        </IconButton>
      )}
    </div>
  );
}

export function Shortcuts() {
  const find = useLooking();
  const own = useUi((s) => s.keys);
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    if (!asking) return;
    const press = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") return setAsking(null);
      const empty = e.key === "Backspace" || e.key === "Delete";
      const combo = empty ? "" : comboOf(e);
      if (combo === null) return;
      if (/^[1-9]$/.test(combo)) return toast("1 to 9 open the places in the navigation");
      const reset = e.ctrlKey && e.shiftKey && e.code === "Digit0";
      if (reset || TAKEN.has(combo))
        return toast(`${reset ? say("Ctrl+Shift+0") : say(combo)} is needed for something else`);
      const before = setKey(asking, combo);
      if (before) toast(`“${before.name}” had these keys and has none now`);
      setAsking(null);
    };
    const away = () => setAsking(null);
    window.addEventListener("keydown", press, true);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("pointerdown", away);
    };
  }, [asking]);
  const shown = ACTIONS.filter((a) => {
    const all = `${a.name} ${say(keyFor(a, own))} shortcuts keys keyboard`.toLowerCase();
    return find.every((w) => all.includes(w));
  });
  if (!shown.length) return null;
  return (
    <>
      <p className="help-note">
        Press the keys of a line to change them. Backspace takes them away, Esc leaves them.
      </p>
      {GROUPS.filter((g) => shown.some((a) => a.group === g)).map((group) => (
        <div key={group}>
          <h3 className="help-group">{group}</h3>
          <dl className="help-keys">
            {shown
              .filter((a) => a.group === group)
              .map((a) => (
                <Row
                  key={a.id}
                  action={a}
                  asking={asking === a.id}
                  onAsk={() => setAsking(asking === a.id ? null : a.id)}
                />
              ))}
          </dl>
        </div>
      ))}
      {!find.length && (
        <dl className="help-keys help-fixed">
          <div>
            <dt>
              <kbd>1</kbd> to <kbd>9</kbd>
            </dt>
            <dd>The places in the navigation, in the order you gave them</dd>
          </div>
          <div>
            <dt>
              <Keys combo="Escape" />
            </dt>
            <dd>Close what is open</dd>
          </div>
          <div>
            <dt>
              <Keys combo="Ctrl+Shift+0" />
            </dt>
            <dd>The usual look again, when a theme or an extension went wrong</dd>
          </div>
        </dl>
      )}
    </>
  );
}
