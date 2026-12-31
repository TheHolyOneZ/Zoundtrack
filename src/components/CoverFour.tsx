import { MusicNoteSimpleIcon } from "@phosphor-icons/react";
import { coverAt } from "@/lib/cover";
import type { Song } from "@/lib/types";

export function CoverFour({
  songs,
  size,
  shown = size ?? 110,
}: {
  songs: Song[];
  size?: number;
  shown?: number;
}) {
  const covers: string[] = [];
  for (const { album } of songs) {
    if (album.cover && !covers.includes(album.cover)) covers.push(album.cover);
    if (covers.length === 4) break;
  }
  if (covers.length < 4)
    return (
      <span className="cover" style={{ width: size }} data-tilt="9" aria-hidden="true">
        {covers[0] ? (
          <img src={coverAt(covers[0], shown * 2)} alt="" draggable={false} />
        ) : (
          <span className="cover-none">
            <MusicNoteSimpleIcon weight="light" />
          </span>
        )}
      </span>
    );
  return (
    <span className="cover cover-four" style={{ width: size }} data-tilt="9" aria-hidden="true">
      {covers.map((c) => (
        <img key={c} src={coverAt(c, shown)} alt="" draggable={false} decoding="async" />
      ))}
      <i className="glare" />
    </span>
  );
}
