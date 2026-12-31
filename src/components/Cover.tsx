import { MusicNoteSimpleIcon, UserIcon } from "@phosphor-icons/react";
import { type CSSProperties, useState } from "react";
import { coverAt } from "@/lib/cover";

export function Cover({
  src,
  size,
  shown = size ?? 300,
  round,
  person,
  tilt,
  className = "",
}: {
  src: string | null;
  size?: number;
  shown?: number;
  round?: boolean;
  person?: boolean;
  tilt?: number;
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const style: CSSProperties = { width: size, borderRadius: round ? "50%" : undefined };
  const Fallback = person ? UserIcon : MusicNoteSimpleIcon;
  return (
    <span className={`cover ${className}`} style={style} data-tilt={tilt} aria-hidden="true">
      {src && broken !== src ? (
        <img
          src={coverAt(src, shown)}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => setBroken(src)}
        />
      ) : (
        <span className="cover-none">
          <Fallback weight="light" />
        </span>
      )}
      {tilt && <i className="glare" />}
    </span>
  );
}
