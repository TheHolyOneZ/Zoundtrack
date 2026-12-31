import {
  CaretLeftIcon,
  CaretRightIcon,
  CopySimpleIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  PowerIcon,
  SquareIcon,
  XIcon,
} from "@phosphor-icons/react";
import { keysNow, useKeysFor } from "@/lib/actions";
import { useNav } from "@/lib/nav";
import { quit } from "@/lib/system";
import { useUi } from "@/lib/ui";
import { type Edge, resize, useMaximized, windowKeys } from "@/lib/window";
import { HubButton } from "./Hub";
import { HomeMark, Mark } from "./Mark";
import { IconButton, menuAt } from "./ui";

const EDGES: Edge[] = [
  "North",
  "South",
  "East",
  "West",
  "NorthEast",
  "NorthWest",
  "SouthEast",
  "SouthWest",
];

export function WindowKeys() {
  const maximized = useMaximized();
  return (
    <span className="top-window" data-slime="row">
      <button type="button" aria-label="Minimize" onClick={windowKeys.minimize}>
        <MinusIcon size={14} />
      </button>
      <button
        type="button"
        aria-label={maximized ? "Restore" : "Maximize"}
        onClick={windowKeys.maximize}
      >
        {maximized ? <CopySimpleIcon size={13} /> : <SquareIcon size={12} />}
      </button>
      <button
        type="button"
        aria-label="Close"
        data-close
        onClick={windowKeys.close}
        onContextMenu={menuAt(() => [
          { icon: <XIcon size={15} />, text: "Close the window", run: windowKeys.close },
          {
            icon: <PowerIcon size={15} />,
            text: "Quit Zoundtrack",
            side: keysNow("quit"),
            run: quit,
          },
        ])}
      >
        <XIcon size={14} />
      </button>
    </span>
  );
}

export function Ways() {
  const { here, trail, back, forward } = useNav();
  return (
    <span className="top-ways" data-slime="row">
      <IconButton
        size="sm"
        data-move="previous"
        label="Back"
        tip="bottom"
        disabled={here === 0}
        onClick={back}
      >
        <CaretLeftIcon size={17} />
      </IconButton>
      <IconButton
        size="sm"
        data-move="next"
        label="Forward"
        tip="bottom"
        disabled={here === trail.length - 1}
        onClick={forward}
      >
        <CaretRightIcon size={17} />
      </IconButton>
    </span>
  );
}

export function SearchButton({ text = "Search songs, artists, playlists" }: { text?: string }) {
  const combo = useKeysFor("search");
  return (
    <button
      type="button"
      className="top-search rim"
      aria-label="Search"
      onClick={() => useUi.getState().set({ search: true })}
    >
      <MagnifyingGlassIcon size={16} />
      <span>{text}</span>
      {combo && <span className="kbd">{combo}</span>}
    </button>
  );
}

export function Edges() {
  if (useMaximized()) return null;
  return EDGES.map((edge) => (
    <i
      key={edge}
      className="edge"
      data-edge={edge}
      onPointerDown={(e) => {
        if (e.button === 0) resize(edge);
      }}
    />
  ));
}

export function TopBar({ bare }: { bare?: boolean }) {
  return (
    <header className="top" data-tauri-drag-region>
      <span className="top-mark">{bare ? <Mark /> : <HomeMark />}</span>
      {!bare && (
        <>
          <Ways />
          <SearchButton />
          <HubButton />
        </>
      )}
      <WindowKeys />
      <Edges />
    </header>
  );
}
