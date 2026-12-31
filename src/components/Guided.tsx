import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import {
  Children,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { calm } from "@/lib/stick";
import { Head } from "./Head";
import { Button, Field } from "./ui";

export const plain = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");

const Looking = createContext<{ words: string[]; part: string }>({ words: [], part: "" });
export const useLooking = () => useContext(Looking).words;
export function useFits(...texts: (string | undefined)[]) {
  const { words, part } = useContext(Looking);
  if (!words.length) return true;
  const all = plain([part, ...texts].join(" "));
  return words.every((w) => all.includes(w));
}

export function Part({
  name,
  side,
  children,
}: {
  name: string;
  also?: string;
  side?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="guided-part" data-part={name}>
      {side ? (
        <div className="head-row">
          <Head>{name}</Head>
          {side}
        </div>
      ) : (
        <Head>{name}</Head>
      )}
      {children}
    </section>
  );
}
export function Block({ about, children }: { about: string; children: ReactNode }) {
  return useFits(about) ? <div className="guided-block">{children}</div> : null;
}

let wanted: string | null = null;
let show: ((name: string) => boolean) | null = null;
export function showPart(name: string) {
  if (!show?.(name)) wanted = name;
}

export function Guided({
  title,
  placeholder,
  children,
}: {
  title: string;
  placeholder: string;
  children: ReactNode;
}) {
  const parts = Children.toArray(children) as ReactElement<{ name?: string; also?: string }>[];
  const names = parts.flatMap((p) => p.props.name ?? []);
  const [text, setText] = useState("");
  const words = plain(useDeferredValue(text)).split(/\s+/).filter(Boolean);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const mark = useRef<HTMLElement>(null);
  const [here, setHere] = useState(names[0]);
  const [left, setLeft] = useState(names);
  const going = useRef<string | null>(null);
  const timer = useRef(0);

  const scroller = () => box.current?.closest<HTMLElement>(".page");
  const partOf = (name: string) =>
    [...(box.current?.querySelectorAll<HTMLElement>(".guided-part") ?? [])].find(
      (p) => p.dataset.part === name,
    );
  const jump = (name: string, quick = false) => {
    const page = scroller();
    const part = partOf(name);
    if (!page || !part) return;
    going.current = name;
    setHere(name);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      going.current = null;
    }, 900);
    const top = part.getBoundingClientRect().top - page.getBoundingClientRect().top;
    const over = Number.parseFloat(getComputedStyle(part).getPropertyValue("--over")) || 0;
    page.scrollTo({
      top: page.scrollTop + top - 26 - over,
      behavior: quick || calm() ? "auto" : "smooth",
    });
  };
  const jumpRef = useRef(jump);
  jumpRef.current = jump;

  useEffect(() => {
    show = (name) => {
      if (!partOf(name)) return false;
      setText("");
      requestAnimationFrame(() => jumpRef.current(name));
      return true;
    };
    if (wanted) {
      const name = wanted;
      wanted = null;
      setTimeout(() => jumpRef.current(name, true), 60);
    }
    return () => {
      show = null;
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const page = scroller();
    if (!page) return;
    const look = () => {
      if (going.current) return;
      const all = [...(box.current?.querySelectorAll<HTMLElement>(".guided-part") ?? [])].filter(
        (p) => p.offsetHeight > 0,
      );
      const line = page.getBoundingClientRect().top + page.clientHeight * 0.3;
      const end = page.scrollTop + page.clientHeight >= page.scrollHeight - 4;
      const now = end ? all.at(-1) : all.findLast((p) => p.getBoundingClientRect().top <= line);
      const name = (now ?? all[0])?.dataset.part;
      if (name) setHere(name);
    };
    const arrived = () => {
      going.current = null;
    };
    page.addEventListener("scroll", look, { passive: true });
    page.addEventListener("scrollend", arrived);
    page.addEventListener("wheel", arrived, { passive: true });
    return () => {
      page.removeEventListener("scroll", look);
      page.removeEventListener("scrollend", arrived);
      page.removeEventListener("wheel", arrived);
    };
  }, []);

  const asked = words.join(" ");
  useLayoutEffect(() => {
    setLeft(names.filter((n) => (partOf(n)?.offsetHeight ?? 0) > 0));
    if (asked) scroller()?.scrollTo({ top: 0 });
  }, [asked, names.join()]);

  useLayoutEffect(() => {
    const button = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (!button || !mark.current) return;
    mark.current.style.transform = `translateY(${button.offsetTop}px)`;
    mark.current.style.height = `${button.offsetHeight}px`;
    const row = button.parentElement;
    if (row && row.scrollWidth > row.clientWidth)
      row.scrollTo({ left: button.offsetLeft - row.clientWidth / 2 + button.offsetWidth / 2 });
  }, [here, left]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() =>
      el.toggleAttribute("data-narrow", (el.parentElement?.clientWidth ?? 0) < 800),
    );
    watch.observe(el.parentElement as HTMLElement);
    el.toggleAttribute("data-narrow", (el.parentElement?.clientWidth ?? 0) < 800);
    return () => watch.disconnect();
  }, []);

  const now = left.includes(here) ? here : left[0];
  return (
    <div ref={box} className="guided">
      <aside ref={list} className="guided-side">
        <h1 className="hero">{title}</h1>
        <Field
          label={placeholder}
          icon={<MagnifyingGlassIcon size={16} />}
          placeholder={placeholder}
          value={text}
          onChange={setText}
        />
        <nav className="guided-list" aria-label={title}>
          <i ref={mark} aria-hidden="true" />
          {left.map((name) => (
            <button
              key={name}
              type="button"
              aria-current={name === now ? "location" : undefined}
              onClick={() => jump(name)}
            >
              {name}
            </button>
          ))}
        </nav>
      </aside>
      <div className="guided-in" data-looking={asked ? "" : undefined}>
        {parts.map((p) => (
          <Looking.Provider
            key={p.key}
            value={{ words, part: `${p.props.name ?? ""} ${p.props.also ?? ""}` }}
          >
            {p}
          </Looking.Provider>
        ))}
        {asked && !left.length && (
          <div className="guided-none">
            <p>Nothing with “{text.trim()}” in here.</p>
            <Button onClick={() => setText("")}>Show everything again</Button>
          </div>
        )}
      </div>
    </div>
  );
}
