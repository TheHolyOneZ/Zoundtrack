import type { ComponentType } from "react";
import type { LookId } from "@/lib/looks";
import type { ThemeId } from "@/lib/ui";
import { AmpFrame } from "./Amp";
import { ArcadeArt, ArcadeFrame } from "./Arcade";
import { BlocksFrame } from "./Blocks";
import { CinemaFrame } from "./Cinema";
import { DeviceFrame } from "./Device";
import { GazetteFrame } from "./Gazette";
import { NeonFrame } from "./Neon";
import { NotchArt, NotchFrame } from "./Notch";
import { PrintFrame } from "./Print";
import type { FrameProps } from "./parts";
import { ReceiverFrame } from "./Receiver";
import { RoomFrame } from "./Room";
import { TerminalArt, TerminalFrame } from "./Terminal";

export interface Theme {
  id: ThemeId;
  name: string;
  about: string;
  look: LookId;
  Frame: ComponentType<FrameProps>;
  Art?: ComponentType<{ cover: string | null; playing: boolean }>;
  flat?: boolean;
  light?: boolean;
}

export const THEMES: Theme[] = [
  { id: "room", look: "night", name: "Room", about: "Glass, lit by the cover", Frame: RoomFrame },
  {
    id: "notch",
    look: "wide",
    name: "Notch",
    about: "Black frame, wide letters",
    Frame: NotchFrame,
    Art: NotchArt,
    flat: true,
  },
  {
    id: "cinema",
    look: "movie",
    name: "Cinema",
    about: "The cover as a film",
    Frame: CinemaFrame,
    flat: true,
  },
  {
    id: "neon",
    look: "neon",
    name: "Neon",
    about: "Night drive to the horizon",
    Frame: NeonFrame,
    flat: true,
  },
  {
    id: "blocks",
    look: "bubble",
    name: "Blocks",
    about: "Soft panels in cover colors",
    Frame: BlocksFrame,
    flat: true,
  },
  {
    id: "receiver",
    look: "story",
    name: "Receiver",
    about: "Walnut and a lit scale",
    Frame: ReceiverFrame,
  },
  {
    id: "amp",
    look: "terminal",
    name: "Amp",
    about: "Gray windows, green display",
    Frame: AmpFrame,
    flat: true,
    light: true,
  },
  {
    id: "terminal",
    look: "terminal",
    name: "Terminal",
    about: "Only letters, one color",
    Frame: TerminalFrame,
    Art: TerminalArt,
    flat: true,
  },
  {
    id: "arcade",
    look: "arcade",
    name: "Arcade",
    about: "Large pixels, sixteen colors",
    Frame: ArcadeFrame,
    Art: ArcadeArt,
    flat: true,
  },
  {
    id: "print",
    look: "wide",
    name: "Print",
    about: "Two inks from the cover",
    Frame: PrintFrame,
    light: true,
  },
  {
    id: "gazette",
    look: "story",
    name: "Gazette",
    about: "The morning paper",
    Frame: GazetteFrame,
    flat: true,
    light: true,
  },
  {
    id: "device",
    look: "melt",
    name: "Device",
    about: "A white radio with a dial",
    Frame: DeviceFrame,
    light: true,
  },
];

export const themeOf = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];
