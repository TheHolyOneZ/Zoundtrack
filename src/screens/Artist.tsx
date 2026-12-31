import { PlayIcon, ShuffleIcon } from "@phosphor-icons/react";
import { Cover } from "@/components/Cover";
import { albumMenu, carry } from "@/components/cardMenu";
import { Head } from "@/components/Head";
import { SongList } from "@/components/SongList";
import { Button } from "@/components/ui";
import { catalog } from "@/lib/catalog";
import { count } from "@/lib/format";
import { useLoad, usePalette } from "@/lib/hooks";
import { playCard } from "@/lib/play";
import { usePlayer } from "@/lib/player";
import type { AlbumCard } from "@/lib/types";
import { Card, CardBones, Empty, Page, Wait } from "./parts";

function Records({ title, cards }: { title: string; cards: AlbumCard[] }) {
  if (cards.length === 0) return null;
  return (
    <>
      <Head>{title}</Head>
      <div className="cards">
        {cards.map((a) => (
          <Card
            key={a.id}
            to={{ at: "album", id: a.id }}
            title={a.title}
            sub={a.year ? String(a.year) : ""}
            cover={a.cover}
            onPlay={() => playCard.album(a.id)}
            menu={() => albumMenu(a)}
            load={() => carry(a.title, a.cover, () => catalog.album(a.id).then((x) => x.songs))}
          />
        ))}
      </div>
    </>
  );
}

export function ArtistPage({ id }: { id: string }) {
  const loaded = useLoad(`artist ${id}`, () => catalog.artist(id));
  const palette = usePalette(loaded.is === "ready" ? loaded.data.picture : null);
  const { play } = usePlayer.getState();
  return (
    <Page label="Artist" light={palette.glow}>
      {(scroller) => (
        <>
          <Wait
            on={loaded}
            bones={
              <>
                <div className="cover-head">
                  <span className="bone size-[176px] rounded-full" />
                  <div className="cover-head-t">
                    <span className="bone h-11 w-72" />
                    <span className="bone mt-6 h-9 w-44 rounded-full" />
                  </div>
                </div>
                <CardBones count={6} />
              </>
            }
          >
            {(artist) => {
              const nothing = artist.albums.length + artist.singles.length === 0;
              const long = artist.name.length > 42 ? "s" : artist.name.length > 18 ? "m" : "l";
              return (
                <>
                  <header className="cover-head" data-person>
                    <div className="tray" data-round>
                      <Cover src={artist.picture} person round />
                    </div>
                    <div className="cover-head-t">
                      <h1 data-size={long} title={artist.name}>
                        {artist.name}
                      </h1>
                      <p>
                        {[
                          artist.albums.length && count(artist.albums.length, "album"),
                          artist.singles.length && count(artist.singles.length, "single"),
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      <div className="cover-head-b">
                        <Button
                          kind="main"
                          disabled={!artist.popular.length}
                          onClick={() => play(artist.popular, 0, false)}
                        >
                          <PlayIcon size={15} weight="fill" />
                          Play
                        </Button>
                        <Button
                          disabled={!artist.popular.length}
                          onClick={() => play(artist.popular, 0, true)}
                        >
                          <ShuffleIcon size={16} />
                          Shuffle
                        </Button>
                      </div>
                    </div>
                  </header>
                  {nothing ? (
                    <Empty title="Nothing to play here">
                      <p>Spotify lists no music for this artist in your country.</p>
                    </Empty>
                  ) : (
                    <>
                      <Head>Most played</Head>
                      <SongList
                        label="Most played"
                        songs={artist.popular}
                        columns="artist"
                        scroller={scroller}
                      />
                      <Records title="Albums" cards={artist.albums} />
                      <Records title="Singles and EPs" cards={artist.singles} />
                    </>
                  )}
                </>
              );
            }}
          </Wait>
        </>
      )}
    </Page>
  );
}
