import { Fragment, type ReactNode } from "react";
import { go, type Route } from "@/lib/nav";
import type { ArtistRef } from "@/lib/types";

export function Link({ to, children }: { to: Route; children: ReactNode }) {
  return (
    <a
      className="link"
      href={`#/${to.at}`}
      draggable={false}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        go(to);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {children}
    </a>
  );
}

export function Artists({ of }: { of: ArtistRef[] }) {
  return of.map((artist, i) => (
    <Fragment key={artist.id + i}>
      {i > 0 && ", "}
      <Link to={{ at: "artist", id: artist.id }}>{artist.name}</Link>
    </Fragment>
  ));
}
