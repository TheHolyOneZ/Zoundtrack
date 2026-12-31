/** Everything an extension of Zoundtrack can use. Explained at https://zsync.eu/zoundtrack/guides/extensions.html */
interface ZtNamed {
  id: string;
  name: string;
}
interface ZtSong {
  id: string;
  title: string;
  artists: ZtNamed[];
  album: { id: string; title: string; cover: string | null; year: number };
  seconds: number;
  explicit: boolean;
  /** Milliseconds since 1970, only in playlists and liked songs. */
  addedAt?: number;
}
interface ZtNow {
  song: ZtSong | null;
  playing: boolean;
  /** Seconds. */
  position: number;
  /** 0 to 1. */
  volume: number;
}
interface ZtPlay {
  song: ZtSong;
  /** Milliseconds since 1970. */
  at: number;
}
interface ZtList {
  id: string;
  title: string;
  owner: string;
  cover: string | null;
  count: number;
}
interface ZtLyrics {
  source: string;
  timing: "none" | "lines" | "words";
  instrumental: boolean;
  lines: { at: number; end?: number; text: string; words?: { at: number; text: string }[] }[];
}

type ZtTheme =
  | "room" | "notch" | "cinema" | "neon" | "blocks" | "receiver"
  | "amp" | "terminal" | "arcade" | "print" | "gazette" | "device";
type ZtMood =
  | "cover" | "ember" | "honey" | "acid" | "mint" | "ocean"
  | "ice" | "violet" | "rose" | "cherry" | "silver";
/** An id, or `{ id, off: true }` to hide it. What is not named comes after what it usually follows. */
type ZtItem = string | { id: string; off?: boolean };
/** `null` is the usual order. */
interface ZtLayout {
  /** `stage crate playlists mixes fresh memories lately` */
  home?: ZtItem[] | null;
  /** `shuffle repeat equalizer lyrics queue mini words more volume` */
  tools?: ZtItem[] | null;
  /** `home library liked files folders mixes listening extensions help settings` */
  places?: ZtItem[] | null;
  side?: "left" | "right" | null;
  /** 240 to 520 pixels. */
  wide?: number | null;
}

type ZtIcon =
  | "bell" | "book" | "chart" | "chat" | "clock" | "dice" | "globe" | "heart" | "lightning"
  | "list" | "moon" | "music" | "note" | "palette" | "play" | "plus" | "sparkle" | "star"
  | "timer" | "trophy" | "wave";
type ZtOptions = { icon?: ZtIcon | (string & {}) };

type ZtDraw = (
  g: OffscreenCanvasRenderingContext2D,
  about: ZtNow & {
    width: number;
    height: number;
    /** Seconds, for movement. */
    time: number;
    /** Accent, text, quiet text, and three colors of the cover. */
    colors: string[];
  },
) => void;

type ZtSome = ZtBlock | ZtBlocks | false | null | undefined | 0 | "";
interface ZtBlocks extends Array<ZtSome> {}
type ZtBlock =
  // Words
  | { title: string }
  | { text: string | number; dim?: boolean; big?: boolean }
  | { number: string | number; label?: string }
  | { code: string }
  // Things to press
  | { button: string; onPress: () => unknown; icon?: ZtOptions["icon"]; main?: boolean; off?: boolean }
  | { field: string; value: string; onChange: (text: string) => unknown; hint?: string; lines?: number; secret?: boolean }
  | { toggle: string; on: boolean; onChange: (on: boolean) => unknown }
  | { slider: string; value: number; max?: number; onChange: (value: number) => unknown }
  | { select: string; options: string[]; value: string; onChange: (value: string) => unknown }
  | { tabs: string[]; value: string; onChange: (value: string) => unknown; label?: string }
  // Many of something
  | { list: { title: string; sub?: string; side?: string; cover?: string | null; onPress?: () => unknown }[] }
  | { grid: { title: string; sub?: string; cover?: string | null; icon?: ZtOptions["icon"]; onPress?: () => unknown }[]; size?: number }
  | { songs: (ZtSong | string)[]; none?: string }
  // Pictures
  | { image: string; height?: number; round?: boolean; label?: string }
  | { canvas: ZtDraw; height?: number }
  | { bar: number; label?: string; side?: string }
  // Order
  | { row: ZtBlocks }
  | { columns: ZtSome[]; widths?: number[] }
  | { box: ZtBlocks; color?: "accent" | "1" | "2" | "3"; pad?: number }
  | { gap: true | number };
type ZtRender = () => ZtSome | Promise<ZtSome>;

declare const zt: {
  /** The new song, or `null`. */
  on(event: "song" | "play" | "pause", listener: (song: ZtSong | null) => unknown): () => void;
  /** Half of a song was heard, or half a minute. */
  on(event: "heard", listener: (play: ZtPlay) => unknown): () => void;
  /** Needs `spectrum`. 56 numbers from 0 to 1, low to high. */
  on(event: "spectrum", listener: (bars: number[]) => unknown): () => void;
  now(): ZtNow;

  /** Needs `control`. */
  player: {
    play(): Promise<void>;
    pause(): Promise<void>;
    toggle(): Promise<void>;
    next(): Promise<void>;
    previous(): Promise<void>;
    seek(seconds: number): Promise<void>;
    volume(volume: number): Promise<void>;
    playSongs(songs: (ZtSong | string)[], startAt?: number): Promise<void>;
    addNext(songs: ZtSong | ZtSong[]): Promise<void>;
    addLater(songs: ZtSong | ZtSong[]): Promise<void>;
  };
  /** Needs `library`. */
  library: {
    liked(): Promise<ZtSong[]>;
    playlists(): Promise<ZtList[]>;
    playlist(id: string): Promise<ZtList & { songs: ZtSong[] }>;
    search(text: string): Promise<{ songs: ZtSong[] }>;
    similar(song: ZtSong): Promise<ZtSong[]>;
    /** The last ones, 200 without a number, 5000 at most. */
    history(count?: number): Promise<ZtPlay[]>;
  };
  /** Needs `lyrics`. Without a song: the one that plays. */
  lyrics(song?: ZtSong): Promise<ZtLyrics | null>;
  /** Needs `look`. */
  look: {
    get(): Promise<{ theme: ZtTheme; mood: ZtMood; rows: "roomy" | "dense"; layout: ZtLayout }>;
    set(wish: { theme?: ZtTheme | (string & {}); mood?: ZtMood | (string & {}); rows?: "roomy" | "dense"; layout?: ZtLayout }): Promise<void>;
    /** A style sheet, as long as the extension runs. An empty text takes it away. */
    style(css: string): Promise<void>;
    /** A whole theme, as in a `.ztheme` file. */
    wear(theme: object | string): Promise<void>;
  };

  /** `home`, `liked`, `listening`, `settings`, `folders`, or the title of an own page. */
  go(page: string): Promise<void>;
  toast(text: string): Promise<void>;

  panel(title: string, draw: ZtRender, options?: ZtOptions): { update(): void };
  page(title: string, draw: ZtRender, options?: ZtOptions): { update(): void };
  homeSection(title: string, draw: ZtRender, options?: ZtOptions): { update(): void };
  /** `size` is 20 to 120 pixels, 34 without it. */
  strip(edge: "top" | "bottom" | "left" | "right", draw: ZtRender, options?: { size?: number }): { update(): void };
  /** A shelf of records in the overlay for games. */
  shelf(title: string, songs: () => ZtSong[] | Promise<ZtSong[]>): { update(): void };
  settings(draw: ZtRender): { update(): void };
  button(title: string, run: () => unknown, options?: ZtOptions): void;
  command(title: string, run: () => unknown, options?: ZtOptions): void;
  songMenu(title: string, run: (song: ZtSong) => unknown, options?: ZtOptions): void;

  store: {
    get<T = any>(key: string, fallback: T): Promise<T>;
    set(key: string, value: unknown): Promise<void>;
  };
  /** Needs `internet:host`. */
  fetch(
    address: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; headers?: Record<string, string>; body?: unknown },
  ): Promise<{ status: number; ok: boolean; text(): Promise<string>; json(): Promise<any> }>;
};
