import { WEB } from "./match";
import type { Song } from "./types";

export interface Named {
  title: string;
  songs: Song[];
  paths?: string[];
}

export function ideaId(title: string, artist: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of `${artist}\n${title}`.toLowerCase().normalize("NFKD")) {
    const n = c.codePointAt(0) ?? 0;
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  return `idea:t:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
export function idea(
  title: string,
  artists: string[],
  more: { album?: string; seconds?: number; year?: number; isrc?: string; id?: string } = {},
): Song {
  const by = artists.map((a) => a.trim()).filter(Boolean);
  return {
    id: more.id || ideaId(title, by[0] ?? ""),
    title: title.trim(),
    artists: (by.length ? by : ["Unknown artist"]).map((name) => ({ id: WEB + name, name })),
    album: {
      id: more.album ? `${WEB}${by[0] ?? ""} ${more.album}` : "",
      title: more.album ?? "",
      cover: null,
      year: more.year ?? 0,
    },
    seconds: more.seconds ?? 0,
    number: 1,
    explicit: false,
    ...(more.isrc ? { isrc: more.isrc } : {}),
  };
}
const spotifyId = (text: string | undefined) => {
  const id = text?.match(
    /(?:spotify:track:|open\.spotify\.com\/(?:intl-\w+\/)?track\/|^)(\w{22})\b/,
  );
  return id ? `spotify:track:${id[1]}` : undefined;
};

function byLine(line: string): Song | null {
  const bare = line
    .replace(/^\s*(\d{1,4}[.)\]:]?|[-*•])\s+/, "")
    .replace(/\s+\(?\d{1,2}:\d{2}\)?\s*$/, "")
    .trim();
  const parts = bare.split(/\s+[-–—]\s+/);
  if (parts.length < 2 || !parts[0] || !parts[1]) return null;
  return idea(parts.slice(1).join(" - "), parts[0].split(/\s*(?:,|;| & | feat\.? | ft\.? )\s*/i));
}
export function readText(text: string): Named | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const songs = lines.flatMap((l) => byLine(l) ?? []);
  if (songs.length < 2 || songs.length < lines.length * 0.6) return null;
  return { title: "Pasted songs", songs };
}

export function table(text: string): string[][] {
  const head = text.slice(0, text.search(/\r?\n|$/));
  const count = (c: string) => head.split(c).length;
  const between = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === between) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((x) => x.trim()));
}

const COLUMNS = {
  title: ["track name", "title", "song", "name", "track", "song name", "titel"],
  artist: [
    "artist name(s)",
    "artist name",
    "artist",
    "artists",
    "artist(s)",
    "kunstler",
    "interpret",
  ],
  album: ["album name", "album", "album title"],
  list: ["playlist name", "playlist"],
  isrc: ["isrc"],
  link: ["track uri", "spotify uri", "spotify - id", "spotify id", "uri", "link", "url"],
  length: ["track duration (ms)", "duration (ms)", "duration_ms", "duration", "seconds", "length"],
};
export function readCsv(text: string, title: string): Named[] {
  const [head, ...rows] = table(text);
  if (!head) return [];
  const names = head.map((h) => h.trim().toLowerCase().normalize("NFKD").replace(/\p{M}/gu, ""));
  const at = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, all]) => [
      key,
      names.indexOf(all.find((n) => names.includes(n)) ?? "\0"),
    ]),
  ) as Record<keyof typeof COLUMNS, number>;
  if (at.title < 0) return [];
  const lists = new Map<string, Song[]>();
  for (const row of rows) {
    const get = (key: keyof typeof COLUMNS) => (at[key] < 0 ? "" : (row[at[key]] ?? "").trim());
    if (!get("title")) continue;
    const length = get("length");
    const number = length.includes(":")
      ? length.split(":").reduce((n, p) => n * 60 + Number(p), 0)
      : Number(length) || 0;
    const song = idea(get("title"), get("artist").split(/[;,]\s*/), {
      album: get("album"),
      isrc: get("isrc"),
      seconds: number > 20_000 ? number / 1000 : number,
      id: spotifyId(get("link")),
    });
    const list = get("list") || title;
    lists.set(list, [...(lists.get(list) ?? []), song]);
  }
  return [...lists].map(([title, songs]) => ({ title, songs }));
}

export function idsIn(text: string): string[] {
  const rows = text
    .split(/\r?\n/)
    .slice(1)
    .filter((r) => r.trim());
  const ids = rows.flatMap((r) => r.match(/^"?([\w-]{11})"?\s*(,|$)/)?.[1] ?? []);
  return ids.length * 2 > rows.length ? ids : [];
}

export function readM3u(text: string, file: string): Named {
  const folder = file.replace(/[\\/][^\\/]*$/, "");
  const slash = file.includes("\\") ? "\\" : "/";
  const named: Named = {
    title: (file.split(/[\\/]/).pop() ?? "Playlist").replace(/\.m3u8?$/i, ""),
    songs: [],
    paths: [],
  };
  let about: { seconds: number; name: string } | null = null;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#PLAYLIST:")) named.title = line.slice(10).trim() || named.title;
    const info = line.match(/^#EXTINF:\s*(-?[\d.]+)[^,]*,(.*)$/);
    if (info) about = { seconds: Math.max(0, Number(info[1])), name: info[2] };
    if (line.startsWith("#")) continue;
    const id = spotifyId(line);
    const yt = line.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/)?.[1];
    const web = /^[a-z]+:\/\//i.test(line) && !line.startsWith("file://");
    if (!web) {
      const local = line.startsWith("file://") ? decodeURIComponent(line.slice(7)) : line;
      const whole = /^([a-z]:)?[\\/]/i.test(local) ? local : `${folder}${slash}${local}`;
      named.paths?.push(whole);
    }
    const song = about && (byLine(about.name) ?? (about.name.trim() ? idea(about.name, []) : null));
    if (song && (id || yt || !web)) {
      const address = id ?? (yt ? `yt:${yt}` : undefined);
      named.songs.push({ ...song, id: address ?? song.id, seconds: about?.seconds ?? 0 });
    }
    about = null;
  }
  return named;
}

type Plist = string | number | boolean | Plist[] | { [key: string]: Plist };
function plist(el: Element | null): Plist {
  if (!el) return "";
  if (el.tagName === "dict") {
    const out: Record<string, Plist> = {};
    for (let k = el.firstElementChild; k; k = k?.nextElementSibling?.nextElementSibling ?? null)
      out[k.textContent ?? ""] = plist(k.nextElementSibling);
    return out;
  }
  if (el.tagName === "array") return [...el.children].map(plist);
  if (el.tagName === "integer" || el.tagName === "real") return Number(el.textContent);
  if (el.tagName === "true" || el.tagName === "false") return el.tagName === "true";
  return el.textContent ?? "";
}
export function readLibrary(xml: Document): Named[] {
  const root = plist(xml.querySelector("plist > dict")) as Record<string, Plist>;
  const tracks = (root.Tracks ?? {}) as Record<string, Record<string, Plist>>;
  const text = (v: Plist | undefined) => (typeof v === "string" ? v : "");
  const songs = new Map(
    Object.values(tracks).flatMap((t) =>
      text(t.Name)
        ? [
            [
              t["Track ID"],
              idea(text(t.Name), [text(t.Artist)], {
                album: text(t.Album),
                year: Number(t.Year) || 0,
                seconds: (Number(t["Total Time"]) || 0) / 1000,
              }),
            ] as const,
          ]
        : [],
    ),
  );
  const lists = (Array.isArray(root.Playlists) ? root.Playlists : []) as Record<string, Plist>[];
  return lists.flatMap((l) => {
    const items = (Array.isArray(l["Playlist Items"]) ? l["Playlist Items"] : []) as {
      "Track ID": number;
    }[];
    const all = items.flatMap((i) => songs.get(i["Track ID"]) ?? []);
    return all.length ? [{ title: text(l.Name) || "Playlist", songs: all }] : [];
  });
}

interface SpotifyData {
  [file: string]: {
    tracks?: { artist?: string; album?: string; track?: string; uri?: string }[];
    playlists?: {
      name?: string;
      items?: {
        track?: { trackName?: string; artistName?: string; albumName?: string; trackUri?: string };
      }[];
    }[];
  };
}
export function readSpotify(data: SpotifyData): Named[] {
  const out: Named[] = [];
  for (const file of Object.values(data)) {
    const liked = (file.tracks ?? []).flatMap((t) =>
      t.track ? [idea(t.track, [t.artist ?? ""], { album: t.album, id: spotifyId(t.uri) })] : [],
    );
    if (liked.length) out.unshift({ title: "Liked songs", songs: liked });
    for (const list of file.playlists ?? []) {
      const songs = (list.items ?? []).flatMap(({ track: t }) =>
        t?.trackName
          ? [
              idea(t.trackName, [t.artistName ?? ""], {
                album: t.albumName,
                id: spotifyId(t.trackUri),
              }),
            ]
          : [],
      );
      if (songs.length) out.push({ title: list.name || "Playlist", songs });
    }
  }
  return out;
}

const cell = (v: string | number | undefined) =>
  /[",\n;]/.test(String(v ?? "")) ? `"${String(v).replaceAll('"', '""')}"` : String(v ?? "");
const by = (s: Song) => s.artists.map((a) => a.name).join(", ");

export const toText = (songs: Song[]) => songs.map((s) => `${by(s)} - ${s.title}`).join("\n");
export const toCsv = (songs: Song[], link: (s: Song) => string | null) =>
  [
    "Title,Artist,Album,Year,Seconds,ISRC,Link",
    ...songs.map((s) =>
      [
        s.title,
        by(s),
        s.album.title,
        s.album.year || "",
        Math.round(s.seconds),
        s.isrc,
        link(s) ?? "",
      ]
        .map(cell)
        .join(","),
    ),
  ].join("\n");
export const toM3u = (title: string, songs: Song[], place: (s: Song) => string | null) =>
  [
    "#EXTM3U",
    `#PLAYLIST:${title}`,
    ...songs.flatMap((s) => {
      const where = place(s);
      return where ? [`#EXTINF:${Math.round(s.seconds)},${by(s)} - ${s.title}`, where] : [];
    }),
  ].join("\n");
