import { demoMode } from "./flags";

export type Source = "spotify" | "file" | "youtube" | "soundcloud" | "idea";
export const SOURCES: Record<Source, string> = {
  spotify: "Spotify",
  file: "Your files",
  youtube: "YouTube",
  soundcloud: "SoundCloud",
  idea: "Only a name",
};

export function sourceOf(id: string): Source {
  if (id.startsWith("file:")) return "file";
  if (id.startsWith("yt:")) return "youtube";
  if (id.startsWith("sc:")) return "soundcloud";
  if (id.startsWith("idea:")) return "idea";
  return "spotify";
}
export const spotifyTakes = (song: { id: string }) =>
  demoMode ? sourceOf(song.id) === "spotify" : song.id.startsWith("spotify:track:");

export function linkOf(song: { id: string }): string | null {
  const [kind, id, more] = song.id.split(":");
  if (kind === "spotify" && id === "track") return `https://open.spotify.com/track/${more}`;
  if (kind === "yt") return `https://www.youtube.com/watch?v=${id}`;
  return null;
}
