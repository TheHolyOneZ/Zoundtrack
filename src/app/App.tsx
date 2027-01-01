import { Tooltip } from "radix-ui";
import { useEffect, useLayoutEffect } from "react";
import { Arrange } from "@/components/Arrange";
import { useLayout } from "@/components/arranged";
import { Choose } from "@/components/Choose";
import { Details } from "@/components/Details";
import { Dragged } from "@/components/Dragged";
import { Drop } from "@/components/Drop";
import { Found } from "@/components/Found";
import { Hub, Several } from "@/components/Hub";
import { Keep } from "@/components/Keep";
import { Loudness } from "@/components/Loudness";
import { Stage } from "@/components/lyrics/Stage";
import { Mini } from "@/components/Mini";
import { MixEditor } from "@/components/MixEditor";
import { OverlayFeed } from "@/components/OverlayFeed";
import { People } from "@/components/People";
import { Room, useCoverColors } from "@/components/Room";
import { Search } from "@/components/Search";
import { Strips } from "@/components/Strips";
import { ThemeMaker } from "@/components/ThemeMaker";
import { Toasts } from "@/components/Toasts";
import { TopBar } from "@/components/TopBar";
import { MenuHere, PromptHere } from "@/components/ui";
import { WebStage } from "@/components/WebStage";
import { runExtensions, useExtensions } from "@/ext/host";
import { hasLibrary, startAccount, useAccount } from "@/lib/account";
import { catalog } from "@/lib/catalog";
import { coarseCovers } from "@/lib/cover";
import { demoMode } from "@/lib/flags";
import { watchFolders } from "@/lib/folders";
import { followAll } from "@/lib/follow";
import { readHistory } from "@/lib/history";
import { useLoad } from "@/lib/hooks";
import { watchPaste } from "@/lib/hub";
import { followLoop } from "@/lib/loop";
import { followManner } from "@/lib/manner";
import { installMoves } from "@/lib/moves";
import { type Route, useRoute } from "@/lib/nav";
import { watchOverlay } from "@/lib/overlay";
import { readOwn, useOwn } from "@/lib/own";
import { readThemes, useTheme, useWorn } from "@/lib/own-themes";
import { runDemoClock, useCurrent, usePlayer, watchPlaying } from "@/lib/player";
import { watchRest } from "@/lib/rest";
import { startSafely } from "@/lib/safe";
import { startSound } from "@/lib/sound";
import { installSlime } from "@/lib/stick";
import { joinSystem } from "@/lib/system";
import { hasPicture, sheet } from "@/lib/theme";
import { installTilt } from "@/lib/tilt";
import { useUi } from "@/lib/ui";
import { useMaximized } from "@/lib/window";
import { watchWords } from "@/lib/words";
import { ArtistPage } from "@/screens/Artist";
import { Allow, ExtensionsPage } from "@/screens/Extensions";
import { ExtPage } from "@/screens/ExtPage";
import { FilesPage, OwnListPage } from "@/screens/Files";
import { FoldersPage } from "@/screens/Folders";
import { HelpPage } from "@/screens/Help";
import { Home } from "@/screens/Home";
import { Library } from "@/screens/Library";
import { ListeningPage } from "@/screens/Listening";
import { AlbumPage, LikedPage, PlaylistPage } from "@/screens/Lists";
import { MixPage } from "@/screens/Mixes";
import { Settings } from "@/screens/Settings";
import { Setup } from "@/screens/Setup";
import { Welcome } from "@/screens/Welcome";
import { themeOf } from "@/themes";
import { FreeFrame } from "@/themes/Free";
import { FrameGuard, Guard } from "./Guard";
import { useKeys } from "./keys";

function Screen({ route }: { route: Route }) {
  switch (route.at) {
    case "library":
      return <Library tab={route.id} />;
    case "liked":
      return <LikedPage />;
    case "album":
      return <AlbumPage key={route.id} id={route.id} />;
    case "playlist":
      return <PlaylistPage key={route.id} id={route.id} />;
    case "artist":
      return <ArtistPage key={route.id} id={route.id} />;
    case "mix":
      return <MixPage key={route.id} id={route.id} />;
    case "files":
      return <FilesPage key={route.id} find={route.id} />;
    case "own":
      return <OwnListPage key={route.id} id={route.id} />;
    case "folders":
      return <FoldersPage />;
    case "page":
      return <ExtPage key={route.id} id={route.id} />;
    case "extensions":
      return <ExtensionsPage />;
    case "help":
      return <HelpPage />;
    case "listening":
      return <ListeningPage />;
    case "settings":
      return <Settings />;
    default:
      return <Home />;
  }
}

const ownSheet = document.head.appendChild(document.createElement("style"));
const extSheet = document.head.appendChild(document.createElement("style"));

function useLikes() {
  const account = useAccount((s) => s.is);
  const loaded = useLoad("liked", catalog.liked);
  const inside = hasLibrary(account);
  const songs = loaded.is === "ready" ? loaded.data : null;
  const files = useOwn((s) => s.liked);
  useEffect(() => {
    if (demoMode) return;
    const own = Object.keys(files);
    if (!inside) usePlayer.setState({ liked: new Set(own) });
    else if (songs) usePlayer.setState({ liked: new Set([...songs.map((s) => s.id), ...own]) });
  }, [songs, inside, files]);
}

export function App() {
  const route = useRoute();
  const song = useCurrent();
  const maximized = useMaximized();
  const glass = useUi((s) => s.glass);
  const motion = useUi((s) => s.motion);
  const pace = useUi((s) => s.pace);
  const search = useUi((s) => s.search);
  const stage = useUi((s) => s.stage);
  const mini = useUi((s) => s.mini);
  const mixing = useUi((s) => s.mixing);
  const keeping = useUi((s) => s.keeping);
  const choosing = useUi((s) => s.choosing);
  const details = useUi((s) => s.details);
  const linking = useUi((s) => s.linking);
  const opened = useUi((s) => s.opened);
  const several = useUi((s) => s.several);
  const passing = useUi((s) => s.passing);
  useKeys();
  useEffect(runDemoClock, []);
  useEffect(startAccount, []);
  useEffect(startSound, []);
  useEffect(readHistory, []);
  useEffect(() => void readOwn(), []);
  useEffect(watchPlaying, []);
  useEffect(watchFolders, []);
  useEffect(watchPaste, []);
  useEffect(followManner, []);
  useEffect(followLoop, []);
  useEffect(followAll, []);
  useEffect(() => {
    if (useUi.getState().beginSmall && !demoMode) useUi.setState({ mini: true });
  }, []);
  useEffect(watchRest, []);
  useEffect(joinSystem, []);
  useEffect(watchWords, []);
  useEffect(watchOverlay, []);
  useEffect(() => void readThemes(), []);
  useEffect(() => startSafely(runExtensions), []);
  useEffect(installSlime, []);
  useEffect(installMoves, []);
  useEffect(installTilt, []);
  useLikes();
  const live = usePlayer((s) => s.live);
  const bare = route.at === "connect" || route.at === "setup";
  const chosen = useTheme();
  const worn = useWorn();
  const own = bare ? null : worn;
  const mood = useUi((s) => s.mood);
  const theme = bare ? "room" : chosen;
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.glass = glass;
    dataset.theme = theme;
    dataset.motion = motion;
    dataset.pace = String(pace);
    const { flat, light } = themeOf(theme);
    document.documentElement.toggleAttribute("data-flat", !!flat);
    document.documentElement.toggleAttribute("data-light", !!light);
    document.documentElement.toggleAttribute("data-mood", mood !== "cover" || !!own?.colors);
    document.documentElement.toggleAttribute("data-own", !!own);
    document.documentElement.toggleAttribute("data-corners", own?.corners != null);
    document.documentElement.toggleAttribute("data-picture", !!own && hasPicture(own));
    ownSheet.textContent = own ? sheet(own) : "";
    document.head.append(ownSheet, extSheet);
  }, [glass, theme, motion, pace, mood, own]);
  const styles = useExtensions((s) =>
    Object.values(s.running)
      .map((r) => r.style)
      .join("\n"),
  );
  useLayoutEffect(() => {
    extSheet.textContent = bare ? "" : styles;
  }, [styles, bare]);
  const { side, wide } = useLayout();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.sideAt = side ?? "right";
    root.toggleAttribute("data-side-wide", wide !== null);
    if (wide !== null) root.style.setProperty("--side-wide", `${wide}px`);
  }, [side, wide]);
  const cover = bare && !live ? "/demo/c-00.jpg" : (song?.album.cover ?? null);
  useCoverColors(cover);
  const { Frame } = themeOf(theme);
  coarseCovers(theme === "arcade");
  return (
    <>
      {route.at !== "connect" && (mini && !bare ? <Mini /> : large())}
      {(route.at === "connect" || passing) && <Welcome />}
      <WebStage />
      <OverlayFeed />
    </>
  );
  function large() {
    const page = (
      <Guard key={JSON.stringify(route)}>
        <Screen route={route} />
      </Guard>
    );
    return (
      <Tooltip.Provider delayDuration={450} skipDelayDuration={250}>
        <div className="window" data-max={maximized || undefined} inert={passing}>
          {own && hasPicture(own) && <div className="own-picture" aria-hidden="true" />}
          {theme === "room" && <Room cover={cover} />}
          {bare ? (
            <>
              <TopBar bare />
              <Setup />
            </>
          ) : (
            <Strips>
              <FrameGuard key={`${theme} ${own?.id}`}>
                {own?.frame ? (
                  <FreeFrame frame={own.frame}>{page}</FreeFrame>
                ) : (
                  <Frame>{page}</Frame>
                )}
              </FrameGuard>
            </Strips>
          )}
          {stage && !bare && <Stage />}
          {search && !bare && <Search />}
          {keeping && !bare && <Keep key={keeping.songs[0]?.id} {...keeping} />}
          {choosing && !bare && <Choose key={choosing.id} song={choosing} />}
          {details && !bare && <Details key={details.id} song={details} />}
          {opened && !bare && <Found opened={opened} />}
          {linking && !bare && <People key={linking.place + linking.text} {...linking} />}
          {!bare && <Hub />}
          {several && !bare && <Several {...several} />}
          {!bare && <Drop />}
          {mixing && !bare && <MixEditor key={mixing.id} mix={mixing} />}
          {!bare && <Dragged />}
          {!bare && <Loudness />}
          <MenuHere />
          <PromptHere />
          {!bare && <ThemeMaker />}
          {!bare && <Arrange />}
          {!bare && <Allow />}
          {!passing && <Toasts />}
        </div>
      </Tooltip.Provider>
    );
  }
}
