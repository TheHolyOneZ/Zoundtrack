import { PlusIcon } from "@phosphor-icons/react";
import { useNamed } from "@/lib/actions";
import { grab, useDrag, useTake } from "@/lib/drag";
import { go, same, useRoute } from "@/lib/nav";
import { routeOf, type Shelf, useShelf } from "@/lib/shelf";
import { newList } from "@/screens/Files";
import { faceOf, takeOf } from "@/screens/Library";
import { type Place, placeAt, usePlaces } from "./arranged";
import { Cover } from "./Cover";
import { carryShelf, shelfMenu } from "./cardMenu";
import { askNew, likeAll } from "./songMenu";
import { menuAt, Tip } from "./ui";

function RailPlace({ place, on }: { place: Place; on: boolean }) {
  const liked = place.id === "liked";
  const falls = useTake(
    `rail ${place.id}`,
    liked ? { say: () => "Like", drop: (songs) => likeAll(songs) } : null,
  );
  const name = liked ? "Liked songs" : place.name;
  return (
    <Tip text={name} side="right">
      <button
        type="button"
        className="rail-i"
        {...falls}
        data-move={place.move}
        data-likes={liked ? "" : undefined}
        aria-label={name}
        aria-current={on ? "page" : undefined}
        onClick={() => go(place.route)}
      >
        {place.icon(21, on)}
      </button>
    </Tip>
  );
}

function ListButton({ list }: { list: Shelf }) {
  const route = useRoute();
  const falls = useTake(`rail ${list.id}`, takeOf(list) ?? null);
  return (
    <Tip text={list.title} side="right">
      <button
        type="button"
        className="rail-list"
        aria-label={list.title}
        aria-current={same(route, routeOf(list)) ? "page" : undefined}
        onClick={() => go(routeOf(list))}
        onContextMenu={menuAt(() => shelfMenu(list))}
        onPointerDown={(e) => grab(e, () => carryShelf(list))}
        {...falls}
      >
        {faceOf(list, 36, 36) ?? <Cover src={list.cover} size={36} />}
      </button>
    </Tip>
  );
}

function Lists() {
  const all = useShelf();
  const named = useNamed();
  const dragging = useDrag((s) => !!s.load);
  const make = useTake("rail new", {
    say: () => "Make a playlist with it",
    drop: (songs, load) => askNew(songs, Array.isArray(load.songs) ? "" : load.title),
  });
  return (
    <>
      <Tip text={named("New playlist", "new")} side="right">
        <button
          type="button"
          className="rail-new"
          aria-label="New playlist"
          data-dragging={dragging || undefined}
          onClick={newList}
          {...make}
        >
          <PlusIcon size={18} />
        </button>
      </Tip>
      {all.slice(0, 12).map((list) => (
        <ListButton key={list.id} list={list} />
      ))}
    </>
  );
}

export { Lists as RailLists };

export function RailPlaces({ part }: { part?: "top" | "bottom" }) {
  const places = usePlaces();
  const at = placeAt(places, useRoute());
  const alone = places.at(-1)?.id === "settings" ? places.length - 1 : places.length;
  const shown =
    part === "top" ? places.slice(0, alone) : part === "bottom" ? places.slice(alone) : places;
  if (!shown.length) return null;
  return (
    <div
      className="rail-places"
      data-slime="row"
      data-soft="18"
      key={shown.map((p) => p.id).join()}
    >
      {shown.map((p) => (
        <RailPlace key={p.id} place={p} on={places.indexOf(p) === at} />
      ))}
    </div>
  );
}

export function Rail() {
  return (
    <nav className="rail glass" aria-label="Main">
      <RailPlaces part="top" />
      <span className="rail-gap" />
      <div className="rail-lists">
        <Lists />
      </div>
      <span className="mt-auto" />
      <RailPlaces part="bottom" />
    </nav>
  );
}
