import { PlayIcon, PushPinIcon, WifiSlashIcon } from "@phosphor-icons/react";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Cover } from "@/components/Cover";
import { Button, type MenuEntry, menuAt } from "@/components/ui";
import { hasLibrary, useAccount } from "@/lib/account";
import { grab, type Load, type Take, useTake } from "@/lib/drag";
import { takeOff } from "@/lib/flight";
import { type Loaded, usePalette } from "@/lib/hooks";
import { go, type Route, useNav } from "@/lib/nav";

const places = new Map<string, number>();
const placeOf = () => {
  const { trail, here } = useNav.getState();
  return `${here} ${JSON.stringify(trail[here])}`;
};
function usePlace(scroller: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const key = placeOf();
    const goal = useNav.getState().again ? (places.get(key) ?? 0) : 0;
    let tries = goal > 0 ? 40 : 0;
    let frame = 0;
    const reach = () => {
      el.scrollTop = goal;
      if (Math.abs(el.scrollTop - goal) > 2 && tries-- > 0) frame = requestAnimationFrame(reach);
    };
    if (tries) reach();
    const stop = () => {
      tries = 0;
    };
    const keep = () => places.set(key, el.scrollTop);
    el.addEventListener("wheel", stop, { passive: true });
    el.addEventListener("scroll", keep, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("wheel", stop);
      el.removeEventListener("scroll", keep);
    };
  }, [scroller]);
}

export function Page({
  label,
  light,
  children,
}: {
  label: string;
  light?: string;
  children: (scroller: RefObject<HTMLDivElement | null>) => ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [, setThere] = useState(false);
  useLayoutEffect(() => setThere(true), []);
  usePlace(scroller);
  return (
    <>
      {light && <div className="page-glow" style={glow(light)} />}
      <main className="page" ref={scroller} aria-label={label}>
        <div className="page-in">{children(scroller)}</div>
      </main>
    </>
  );
}

export function Wait<T>({
  on,
  bones,
  free,
  children,
}: {
  on: Loaded<T>;
  bones: ReactNode;
  free?: boolean;
  children: (data: T) => ReactNode;
}) {
  const account = useAccount((s) => s.is);
  if (!free && !hasLibrary(account)) return <LogIn />;
  if (on.is === "loading") return bones;
  if (on.is === "failed")
    return (
      <Empty title="This could not be loaded" icon={<WifiSlashIcon size={26} weight="light" />}>
        <p>Zoundtrack got no answer from Spotify. Check your connection and try again.</p>
        <Button onClick={on.again}>Try again</Button>
      </Empty>
    );
  return children(on.data);
}

function LogIn() {
  return (
    <Empty title="Your music is not here yet">
      <p>Log in with Spotify once, and your playlists and liked songs show up here.</p>
      <Button kind="main" onClick={() => go({ at: "setup" })}>
        Log in with Spotify
      </Button>
    </Empty>
  );
}

export function Empty({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon}
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

export function PlayDot({ label, onPlay }: { label: string; onPlay: () => void }) {
  return (
    <button
      type="button"
      className="play-dot"
      data-slime=""
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onPlay();
      }}
    >
      <PlayIcon size={16} weight="fill" />
    </button>
  );
}

export function Card({
  to,
  title,
  sub,
  cover,
  person,
  onPlay,
  face,
  pinned,
  menu,
  load,
  take,
}: {
  to: Route;
  title: string;
  sub: string;
  cover: string | null;
  person?: boolean;
  onPlay?: () => void;
  face?: ReactNode;
  pinned?: boolean;
  menu?: () => MenuEntry[];
  load?: () => Load;
  take?: Take;
}) {
  const falls = useTake(`card ${title} ${"id" in to ? to.id : to.at}`, take ?? null);
  return (
    <div
      className="card"
      data-tilts=""
      data-person={person || undefined}
      onContextMenu={menu && menuAt(menu)}
      onPointerDown={(e) => load && grab(e, load)}
      {...falls}
    >
      <button
        type="button"
        className="card-open"
        title={title}
        onClick={(e) => {
          takeOff(e.currentTarget.querySelector(".cover"), cover);
          go(to);
        }}
      >
        {face ?? <Cover src={cover} round={person} person={person} tilt={person ? 6 : 9} />}
        <b>
          {pinned && <PushPinIcon size={12} weight="fill" className="card-pin" />}
          {title}
        </b>
        <small>{sub}</small>
      </button>
      {onPlay && <PlayDot label={`Play ${title}`} onPlay={onPlay} />}
    </div>
  );
}

export function Bones({ count = 12, person }: { count?: number; person?: boolean }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="card">
      <span
        className="bone aspect-square"
        style={{ borderRadius: person ? "50%" : "var(--r-cover)" }}
      />
      <span className="bone mt-3 h-3 w-3/4" />
      <span className="bone mt-2 h-2.5 w-1/2" />
    </div>
  ));
}
export const CardBones = (props: { count?: number; person?: boolean }) => (
  <div className="cards">
    <Bones {...props} />
  </div>
);

export function RowBones({ count = 12 }: { count?: number }) {
  return (
    <div className="grid gap-[18px] pt-2">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="bone h-4" style={{ width: `${92 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function Glow({
  cover,
  children,
  className,
}: {
  cover: string | null;
  children: ReactNode;
  className: string;
}) {
  const palette = usePalette(cover);
  return (
    <div className={`lit ${className}`} style={glow(palette.glow)}>
      {children}
    </div>
  );
}
