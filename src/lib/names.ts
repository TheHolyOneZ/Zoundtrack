import type { ArtistRef } from "./types";

export const names = (of: ArtistRef[]) => of.map((a) => a.name).join(", ");
