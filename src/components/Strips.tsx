import type { ReactNode } from "react";
import { Blocks } from "@/ext/Blocks";
import { EDGES, useExtensions } from "@/ext/host";

export function Strips({ children }: { children: ReactNode }) {
  const running = useExtensions((s) => s.running);
  const all = Object.entries(running).flatMap(([ext, r]) => r.strips.map((s) => ({ ...s, ext })));
  return (
    <div className="framed">
      {EDGES.map((edge) => {
        const here = all.filter((s) => s.edge === edge);
        const [first] = here;
        if (!first) return null;
        const size = Math.max(...here.map((s) => s.size));
        const flat = edge === "top" || edge === "bottom";
        return (
          <aside
            key={edge}
            className="strip"
            data-edge={edge}
            aria-label={first.title}
            style={flat ? { height: size } : { width: size }}
          >
            {here.map((s) => (
              <Blocks key={`${s.ext} ${s.id}`} id={s.ext} blocks={s.blocks} />
            ))}
          </aside>
        );
      })}
      <div className="framed-in">{children}</div>
    </div>
  );
}
