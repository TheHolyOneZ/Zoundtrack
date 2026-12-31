export interface ArtistRef {
  id: string;
  name: string;
}
export interface AlbumRef {
  id: string;
  title: string;
  cover: string | null;
  year: number;
}
export interface Song {
  id: string;
  title: string;
  artists: ArtistRef[];
  album: AlbumRef;
  seconds: number;
  number: number;
  explicit: boolean;
  isrc?: string;
  addedAt?: number;
}

export interface ListCard {
  id: string;
  title: string;
  owner: string;
  cover: string | null;
  count: number;
  edit?: boolean;
}
export interface AlbumCard extends AlbumRef {
  artists: ArtistRef[];
}
export interface ArtistCard extends ArtistRef {
  picture: string | null;
  count: number;
}

export interface Album extends AlbumCard {
  songs: Song[];
}
export interface Playlist {
  id: string;
  title: string;
  owner: string;
  about: string;
  cover: string | null;
  edit?: boolean;
  songs: Song[];
}
export interface Artist extends ArtistRef {
  picture: string | null;
  popular: Song[];
  albums: AlbumCard[];
  singles: AlbumCard[];
}
export interface Home {
  liked: ListCard | null;
  playlists: ListCard[];
  fresh: AlbumCard[];
  lately: Song[];
  memories: Song[];
}
export interface Library {
  playlists: ListCard[];
  albums: AlbumCard[];
  artists: ArtistCard[];
}
export interface Found {
  songs: Song[];
  albums: AlbumCard[];
  artists: ArtistCard[];
  playlists: ListCard[];
}

export interface Word {
  at: number;
  text: string;
}
export interface Line {
  at: number;
  end?: number;
  text: string;
  words?: Word[];
}
export interface Lyrics {
  source: string;
  timing: "none" | "lines" | "words";
  instrumental: boolean;
  lines: Line[];
}

export interface Entry {
  id: string;
  at: number | null;
}

export interface Catalog {
  home(): Promise<Home>;
  library(): Promise<Library>;
  liked(): Promise<Song[]>;
  album(id: string): Promise<Album>;
  playlist(id: string): Promise<Playlist>;
  artist(id: string): Promise<Artist>;
  search(text: string): Promise<Found>;
  radio(id: string): Promise<Song[]>;
  lyrics(song: Song): Promise<Lyrics | null>;
  like(id: string, on: boolean): Promise<void>;
  listNew(title: string, songs: string[]): Promise<string>;
  listAdd(id: string, songs: string[]): Promise<number>;
  listRemove(id: string, songs: Entry[]): Promise<number>;
  listName(id: string, title: string): Promise<void>;
  listMove(id: string, songs: Entry[], before: Entry | null): Promise<void>;
  listForget(id: string): Promise<void>;
}
