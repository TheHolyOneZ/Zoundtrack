import { CaretRightIcon } from "@phosphor-icons/react";
import { ContextMenu, Dialog, DropdownMenu, Switch, Tooltip } from "radix-ui";
import {
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type MenuEntry, useUi } from "@/lib/ui";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> };

export function Button({
  kind = "plain",
  className = "",
  ...rest
}: ButtonProps & { kind?: "main" | "plain" | "quiet" }) {
  return (
    <button
      type="button"
      data-kind={kind}
      data-slime={kind === "quiet" ? undefined : ""}
      className={`btn ${className}`}
      {...rest}
    />
  );
}

export function Tip({
  text,
  side = "top",
  children,
}: {
  text: string;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          className="tip glass-live"
          side={side}
          sideOffset={8}
          collisionPadding={10}
        >
          {text}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function IconButton({
  label,
  on,
  size,
  tip = "top",
  ...rest
}: ButtonProps & {
  label: string;
  on?: boolean;
  size?: "sm";
  tip?: "top" | "right" | "bottom" | "left";
}) {
  return (
    <Tip text={label} side={tip}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={on}
        data-on={on || undefined}
        data-size={size}
        className="ibtn"
        {...rest}
      />
    </Tip>
  );
}

export function Tabs<T extends string>({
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
  const box = useRef<HTMLDivElement>(null);
  const piece = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const place = () => {
      const active = box.current?.querySelector<HTMLElement>('[data-state="active"]');
      if (piece.current) piece.current.style.opacity = active ? "" : "0";
      if (!active || !piece.current) return;
      piece.current.style.width = `${active.offsetWidth}px`;
      piece.current.style.transform = `translateX(${active.offsetLeft}px)`;
    };
    place();
    const frame = requestAnimationFrame(() => setReady(true));
    const watch = new ResizeObserver(place);
    for (const button of box.current?.querySelectorAll("button") ?? []) watch.observe(button);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [value, options.length]);
  const step = (by: number) => {
    const at = options.findIndex(([v]) => v === value);
    const [to] = options[(at + by + options.length) % options.length];
    onChange(to);
    requestAnimationFrame(() =>
      box.current?.querySelector<HTMLElement>('[data-state="active"]')?.focus(),
    );
  };
  return (
    <div
      ref={box}
      role="tablist"
      aria-label={label}
      className="tabs"
      data-slime="row"
      data-ready={ready || undefined}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }}
    >
      <i ref={piece} className="tabs-piece" />
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          tabIndex={v === value ? 0 : -1}
          data-state={v === value ? "active" : "idle"}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  on,
  off,
  onChange,
}: {
  label: string;
  on: boolean;
  off?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Switch.Root
      className="switch"
      aria-label={label}
      checked={on}
      disabled={off}
      onCheckedChange={onChange}
    >
      <Switch.Thumb asChild>
        <i />
      </Switch.Thumb>
    </Switch.Root>
  );
}

export function Slide({
  label,
  value,
  max = 1,
  step = max / 20,
  say,
  live = false,
  follow,
  onChange,
  onPreview,
  marks,
}: {
  label: string;
  value?: number;
  max?: number;
  step?: number;
  say: (value: number) => string;
  live?: boolean;
  follow?: (tell: (value: number) => void) => () => void;
  onChange: (value: number) => void;
  onPreview?: (value: number | null) => void;
  marks?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const now = useRef(value ?? 0);
  const words = useRef(say);
  words.current = say;
  const show = (v: number) => {
    now.current = v;
    const el = box.current;
    if (!el) return;
    const at = max > 0 ? Math.min(1, Math.max(0, v / max)) : 0;
    for (const part of el.querySelectorAll<HTMLElement>(".slide-fill, .slide-head"))
      part.style.setProperty("--at", String(at));
    el.setAttribute("aria-valuenow", String(Math.round(v * 100) / 100));
    el.setAttribute("aria-valuetext", words.current(v));
  };
  const showRef = useRef(show);
  showRef.current = show;
  useLayoutEffect(() => {
    if (value !== undefined && !held.current) showRef.current(value);
  }, [value]);
  useEffect(() => follow?.((v) => !held.current && showRef.current(v)), [follow, max]);
  const from = (x: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (x - r.left) / r.width)) * max;
  };
  const move = (v: number) => {
    show(v);
    if (live) onChange(v);
    else onPreview?.(v);
  };
  return (
    <div
      ref={box}
      className="slide"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value ?? 0}
      onPointerDown={(e) => {
        if (e.button !== 0 || max <= 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = true;
        e.currentTarget.dataset.held = "";
        move(from(e.clientX));
      }}
      onPointerMove={(e) => held.current && move(from(e.clientX))}
      onLostPointerCapture={(e) => {
        if (!held.current) return;
        held.current = false;
        delete e.currentTarget.dataset.held;
        onChange(now.current);
        onPreview?.(null);
      }}
      onKeyDown={(e) => {
        const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.key];
        if (!by) return;
        e.preventDefault();
        const v = Math.min(max, Math.max(0, now.current + by));
        show(v);
        onChange(v);
      }}
    >
      <span className="slide-track">
        <span className="slide-fill" />
      </span>
      {marks}
      <span className="slide-head">
        <i />
      </span>
    </div>
  );
}

export type { MenuEntry } from "@/lib/ui";

type Kind = typeof ContextMenu | typeof DropdownMenu;
const entries = (items: MenuEntry[], kind: Kind): ReactNode[] => {
  const Menu = kind as typeof DropdownMenu;
  return items.map((item, i) => {
    if (item === "gap") return <div key={`gap${i}`} className="menu-gap" />;
    const inside = (
      <>
        {item.icon}
        <span>{item.text}</span>
        {item.side && <em>{item.side}</em>}
      </>
    );
    const key = `${item.text}${i}`;
    if (!item.more)
      return (
        <Menu.Item key={key} className="menu-item" onSelect={item.run} disabled={item.off}>
          {inside}
        </Menu.Item>
      );
    return (
      <Menu.Sub key={key}>
        <Menu.SubTrigger className="menu-item" disabled={item.off}>
          {inside}
          <CaretRightIcon size={13} />
        </Menu.SubTrigger>
        <Menu.Portal>
          <Menu.SubContent
            className="menu menu-sub glass-live"
            sideOffset={4}
            alignOffset={-6}
            collisionPadding={12}
          >
            <Entries items={item.more} as={kind} />
          </Menu.SubContent>
        </Menu.Portal>
      </Menu.Sub>
    );
  });
};

function Entries({ items, as }: { items: () => MenuEntry[]; as: Kind }) {
  return entries(items(), as);
}

export function RightClick({ items, children }: { items: () => MenuEntry[]; children: ReactNode }) {
  const [round, setRound] = useState(0);
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild onContextMenu={() => setRound((r) => r + 1)}>
        {children}
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="menu glass-live" collisionPadding={12}>
          <Entries key={round} items={items} as={ContextMenu} />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function MenuButton({ items, children }: { items: () => MenuEntry[]; children: ReactNode }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="menu glass-live"
          align="start"
          sideOffset={6}
          collisionPadding={12}
        >
          <Entries items={items} as={DropdownMenu} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export const menuAt =
  (items: () => MenuEntry[]) =>
  (e: { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void }) => {
    e.preventDefault();
    e.stopPropagation();
    useUi.setState({ menu: { x: e.clientX, y: e.clientY, items: items() } });
  };

export function MenuHere() {
  const menu = useUi((s) => s.menu);
  const last = useRef(menu);
  if (menu) last.current = menu;
  const at = last.current;
  return (
    <DropdownMenu.Root
      key={at ? `${at.x} ${at.y}` : ""}
      modal={false}
      open={!!menu}
      onOpenChange={(open) => !open && useUi.setState({ menu: null })}
    >
      <DropdownMenu.Trigger asChild>
        <span
          aria-hidden="true"
          className="menu-here"
          style={{ left: at?.x ?? 0, top: at?.y ?? 0 }}
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="menu glass-live"
          align="start"
          sideOffset={2}
          collisionPadding={12}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          {entries(at?.items ?? [], DropdownMenu)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function PromptHere() {
  const prompt = useUi((s) => s.prompt);
  const [text, setText] = useState("");
  const field = useRef<HTMLFormElement>(null);
  useEffect(() => {
    setText(prompt?.value ?? "");
    requestAnimationFrame(() => field.current?.querySelector("input")?.select());
  }, [prompt]);
  const close = () => useUi.setState({ prompt: null });
  if (!prompt) return null;
  const run = (answer: string) => {
    close();
    prompt.run(answer);
  };
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            asChild
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              field.current?.querySelector<HTMLElement>("input, [type=submit]")?.focus();
            }}
          >
            <form
              ref={field}
              className="ask glass-live"
              onSubmit={(e) => {
                e.preventDefault();
                if (prompt.about || text.trim()) run(text.trim());
              }}
            >
              <Dialog.Title>{prompt.title}</Dialog.Title>
              {prompt.about ? (
                <p>{prompt.about}</p>
              ) : (
                <input
                  autoFocus
                  className="ask-field"
                  aria-label={prompt.title}
                  placeholder={prompt.placeholder}
                  value={text}
                  maxLength={200}
                  spellCheck={false}
                  onChange={(e) => setText(e.target.value)}
                />
              )}
              {prompt.hint && <p className="ask-hint">{prompt.hint}</p>}
              {!!prompt.known?.length && (
                <div className="chips">
                  {prompt.known.map((word) => (
                    <button
                      key={word}
                      type="button"
                      className="chip"
                      data-slime=""
                      data-state="off"
                      onClick={() => run(word)}
                    >
                      <span>{word}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="ask-foot">
                <Button kind={prompt.other ? "quiet" : "plain"} onClick={close}>
                  Cancel
                </Button>
                {prompt.other && (
                  <Button
                    onClick={() => {
                      close();
                      prompt.other?.run();
                    }}
                  >
                    {prompt.other.text}
                  </Button>
                )}
                <Button kind="main" type="submit" disabled={!prompt.about && !text.trim()}>
                  {prompt.yes}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Field({
  label,
  icon,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  icon?: ReactNode;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field-line">
      {icon}
      <input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
