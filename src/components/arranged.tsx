import {
  ChartDonutIcon,
  ClockCounterClockwiseIcon,
  DotsThreeIcon,
  FileAudioIcon,
  FolderSimpleIcon,
  GearSixIcon,
  HeartIcon,
  HouseSimpleIcon,
  type Icon,
  MicrophoneStageIcon,
  PictureInPictureIcon,
  PuzzlePieceIcon,
  QuestionIcon,
  QueueIcon,
  RepeatIcon,
  ShuffleIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  SpeakerHighIcon,
  StackIcon,
  TextTIcon,
  VinylRecordIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useMemo } from "react";
import { ExtIcon } from "@/ext/Blocks";
import { type Running, useExtensions } from "@/ext/host";
import { arrange, type Item, type Layout, type Part, together, USUAL } from "@/lib/layout";
import { type Route, same } from "@/lib/nav";
import { useWorn, worn } from "@/lib/own-themes";
import { useUi } from "@/lib/ui";

export interface Thing {
  id: string;
  name: string;
  icon: (size: number, on?: boolean) => ReactNode;
}
export interface Place extends Thing {
  route: Route;
  move: string;
}

const draw =
  (Shape: Icon) =>
  (size: number, on?: boolean): ReactNode => <Shape size={size} weight={on ? "fill" : "light"} />;

const PLACES: Place[] = [
  { id: "home", name: "Home", icon: draw(HouseSimpleIcon), route: { at: "home" }, move: "hop" },
  {
    id: "library",
    name: "Library",
    icon: draw(StackIcon),
    route: { at: "library", id: "playlists" },
    move: "fall",
  },
  { id: "liked", name: "Liked", icon: draw(HeartIcon), route: { at: "liked" }, move: "beat" },
  {
    id: "files",
    name: "My files",
    icon: draw(FileAudioIcon),
    route: { at: "files", id: "" },
    move: "hop",
  },
  {
    id: "folders",
    name: "Folders",
    icon: draw(FolderSimpleIcon),
    route: { at: "folders" },
    move: "hop",
  },
  {
    id: "mixes",
    name: "Mixes",
    icon: draw(SparkleIcon),
    route: { at: "library", id: "mixes" },
    move: "flip",
  },
  {
    id: "listening",
    name: "Listening",
    icon: draw(ChartDonutIcon),
    route: { at: "listening" },
    move: "turn",
  },
  {
    id: "extensions",
    name: "Extensions",
    icon: draw(PuzzlePieceIcon),
    route: { at: "extensions" },
    move: "hop",
  },
  { id: "help", name: "Help", icon: draw(QuestionIcon), route: { at: "help" }, move: "shake" },
  {
    id: "settings",
    name: "Settings",
    icon: draw(GearSixIcon),
    route: { at: "settings" },
    move: "gear",
  },
];
const TOOLS: Thing[] = [
  { id: "shuffle", name: "Shuffle", icon: draw(ShuffleIcon) },
  { id: "repeat", name: "Repeat", icon: draw(RepeatIcon) },
  { id: "equalizer", name: "Equalizer", icon: draw(SlidersHorizontalIcon) },
  { id: "lyrics", name: "Lyrics", icon: draw(MicrophoneStageIcon) },
  { id: "queue", name: "Queue", icon: draw(QueueIcon) },
  { id: "mini", name: "Small player", icon: draw(PictureInPictureIcon) },
  { id: "words", name: "Lyrics on the desktop", icon: draw(TextTIcon) },
  { id: "more", name: "More", icon: draw(DotsThreeIcon) },
  { id: "volume", name: "Volume", icon: draw(SpeakerHighIcon) },
];
const SECTIONS: Thing[] = [
  { id: "stage", name: "The song that plays", icon: draw(VinylRecordIcon) },
  { id: "crate", name: "Your crate", icon: draw(StackIcon) },
  { id: "playlists", name: "Playlists side by side", icon: draw(StackIcon) },
  { id: "mixes", name: "Mixes", icon: draw(SparkleIcon) },
  { id: "fresh", name: "New from artists you like", icon: draw(VinylRecordIcon) },
  { id: "memories", name: "Liked around this day", icon: draw(HeartIcon) },
  { id: "lately", name: "Played lately", icon: draw(ClockCounterClockwiseIcon) },
];

const extIcon = (name: string) => (size: number) => <ExtIcon name={name} size={size} />;

function things(part: Part, running: Record<string, Running>): Thing[] {
  const own = part === "home" ? SECTIONS : part === "tools" ? TOOLS : PLACES;
  const more = Object.entries(running).flatMap(([ext, r]): (Thing | Place)[] => {
    if (part === "home")
      return r.sections.map((s) => ({
        id: `ext ${ext} ${s.id}`,
        name: s.title,
        icon: extIcon(s.icon),
      }));
    if (part === "tools")
      return r.buttons.map((b) => ({
        id: `ext ${ext} ${b.call}`,
        name: b.title,
        icon: extIcon(b.icon),
      }));
    return r.pages.map((p) => ({
      id: `ext ${ext} ${p.id}`,
      name: p.title,
      icon: extIcon(p.icon),
      route: { at: "page", id: `${ext} ${p.id}` },
      move: "hop",
    }));
  });
  return [...own, ...more];
}

function inOrder(part: Part, layout: Layout, running: Record<string, Running>) {
  const all = things(part, running);
  const more: Item[] = all.filter((t) => t.id.startsWith("ext ")).map(({ id }) => ({ id }));
  const order = arrange(part, layout[part], more);
  return order.flatMap(({ id, off }) => {
    const thing = all.find((t) => t.id === id);
    return thing ? [{ ...thing, off }] : [];
  });
}

export function useLayout(): Layout {
  const user = useUi((s) => s.layout);
  const theme = useWorn()?.layout ?? null;
  return useMemo(() => together(user, theme), [user, theme]);
}
export function useThings(part: Part): (Thing & { off?: boolean })[] {
  const layout = useLayout();
  const running = useExtensions((s) => s.running);
  return useMemo(() => inOrder(part, layout, running), [part, layout, running]);
}
export const useShown = (part: Part) => {
  const all = useThings(part);
  return useMemo(() => all.filter((t) => !t.off), [all]);
};
export const usePlaces = () => useShown("places") as unknown as Place[];
export const placesNow = () =>
  inOrder(
    "places",
    together(useUi.getState().layout, worn()?.layout ?? null),
    useExtensions.getState().running,
  ).filter((p) => !p.off) as unknown as Place[];

const IN_LIBRARY = ["library", "files", "own", "mix", "playlist", "album", "artist", "folders"];
export function placeAt(places: Place[], route: Route) {
  const exact = places.findIndex((p) => same(p.route, route));
  if (exact >= 0) return exact;
  return IN_LIBRARY.includes(route.at) ? places.findIndex((p) => p.id === "library") : -1;
}

const setLayout = (values: Partial<Layout>) =>
  useUi.setState((s) => ({ layout: { ...s.layout, ...values } }));
export const arranged = {
  set: (part: Part, list: Item[]) =>
    setLayout({ [part]: list.map(({ id, off }) => (off ? { id, off } : { id })) }),
  side: (side: Layout["side"]) => setLayout({ side }),
  wide: (wide: number | null) => setLayout({ wide }),
  reset: (part?: Part) => setLayout(part ? { [part]: null } : USUAL),
};
