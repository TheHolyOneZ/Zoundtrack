import type { Place } from "./ui";

export type PickId = "spotify" | "youtube" | "soundcloud" | "files" | "links";
export type StepId = "hello" | "what" | PickId | "look" | "games" | "discord" | "stay" | "end";
export type Voice = "spotify" | "web";

export interface Welcome {
  picks: PickId[];
  at: StepId;
  done: PickId[];
  premium?: boolean;
  voice?: Voice;
}
export const BEGIN: Welcome = { picks: [], at: "what", done: [] };

export const PICKS: { id: PickId; name: string; about: string; color: string }[] = [
  {
    id: "spotify",
    name: "Spotify",
    about: "Your playlists and likes, with Premium or without",
    color: "#f0ae3c",
  },
  { id: "youtube", name: "YouTube Music", about: "Nearly every song there is", color: "#f0607c" },
  {
    id: "soundcloud",
    name: "SoundCloud",
    about: "Remixes, sets and small artists",
    color: "#2fc4bc",
  },
  {
    id: "files",
    name: "My own files",
    about: "MP3, FLAC and 18 more kinds, from any folder",
    color: "#6c9cf7",
  },
  {
    id: "links",
    name: "Apple Music or Deezer",
    about: "Your playlists come over by link",
    color: "#d07be6",
  },
];
export const pickOf = (id: PickId) => PICKS.find((p) => p.id === id) as (typeof PICKS)[number];

export function stepsOf(picks: PickId[], games: boolean): StepId[] {
  const chosen = PICKS.flatMap((p) => (picks.includes(p.id) ? p.id : []));
  return [
    "hello",
    "what",
    ...chosen,
    "look",
    ...(games ? (["games"] as const) : []),
    "discord",
    "stay",
    "end",
  ];
}

export function placesOf(picks: PickId[], voice: Voice | undefined): Place[] {
  const web = (["youtube", "soundcloud"] as const).filter((p) => picks.includes(p));
  const all: Place[] = voice === "web" && !web.length ? ["youtube", "soundcloud"] : web;
  return voice === "spotify" ? ["spotify", ...all] : [...all, "spotify"];
}

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lightOf = (hex: string) =>
  [1, 3, 5].map((i) => linear(Number.parseInt(hex.slice(i, i + 2), 16) / 255)) as [
    number,
    number,
    number,
  ];
