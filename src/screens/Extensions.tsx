import {
  CheckIcon,
  ClipboardTextIcon,
  DotsThreeIcon,
  ExportIcon,
  FolderOpenIcon,
  GlobeIcon,
  type Icon,
  MicrophoneStageIcon,
  MusicNotesIcon,
  PaintBrushIcon,
  PlayIcon,
  ShieldCheckIcon,
  StackIcon,
  TrashIcon,
  WarningCircleIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { Dialog } from "radix-ui";
import { Head } from "@/components/Head";
import { Button, MenuButton, Toggle } from "@/components/ui";
import { Blocks } from "@/ext/Blocks";
import {
  decide,
  type Extension,
  type Manifest,
  removeExtension,
  useExtensions,
  writeExtension,
} from "@/ext/host";
import { demoMode } from "@/lib/flags";
import { giveExtension } from "@/lib/hub";
import { setup } from "@/lib/sound";
import { useUi } from "@/lib/ui";
import { Page } from "./parts";

const WISHES: Record<string, [Icon, string]> = {
  control: [PlayIcon, "Play, pause, skip, and put songs into the queue"],
  library: [StackIcon, "Read your liked songs, playlists and what you listened to"],
  look: [PaintBrushIcon, "Change how Zoundtrack looks and where things stand"],
  lyrics: [MicrophoneStageIcon, "Read the lyrics of songs"],
  spectrum: [WaveformIcon, "See how loud the music is, not hear it"],
};
const wishOf = (may: string): [Icon, string] =>
  WISHES[may] ?? [GlobeIcon, `Send and get data from ${may.replace("internet:", "")}`];

export function Allow() {
  const e = useExtensions((s) => s.asking);
  const close = () => useExtensions.setState({ asking: null });
  return (
    <Dialog.Root open={!!e} onOpenChange={(open) => !open && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room" />
        <Dialog.Content
          className="allow glass-live"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
        >
          {e && (
            <>
              <Dialog.Title>{e.name} wants to</Dialog.Title>
              <ul>
                <li>
                  <MusicNotesIcon size={19} weight="light" />
                  Know which song plays
                </li>
                {e.may.map((may) => {
                  const [Shape, text] = wishOf(may);
                  return (
                    <li key={may}>
                      <Shape size={19} weight="light" />
                      {text}
                    </li>
                  );
                })}
              </ul>
              <p>
                <ShieldCheckIcon size={18} weight="light" />
                It never gets your login, your files or the sound itself. You can switch it off at
                any time.
              </p>
              <footer>
                <Button kind="quiet" onClick={close}>
                  Not now
                </Button>
                <Button kind="main" onClick={() => decide(e, true)}>
                  Allow
                </Button>
              </footer>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Card({ e }: { e: Extension }) {
  const running = useExtensions((s) => s.running[e.id]);
  return (
    <article className="ext">
      <header>
        <span>
          <h3>{e.name}</h3>
          <small>{[e.by && `By ${e.by}`, `Version ${e.version}`].filter(Boolean).join(", ")}</small>
        </span>
        <MenuButton
          items={() => [
            {
              icon: <ClipboardTextIcon size={17} weight="light" />,
              text: "Copy as a code",
              side: "for a chat",
              run: () => void giveExtension(e, "code"),
            },
            {
              icon: <ExportIcon size={17} weight="light" />,
              text: "Save as a file",
              run: () => void giveExtension(e, "file"),
            },
            {
              icon: <FolderOpenIcon size={17} weight="light" />,
              text: "Open its folder",
              run: () => void invoke("extension_folder", { id: e.id }),
            },
            {
              icon: <TrashIcon size={17} weight="light" />,
              text: "Remove",
              run: () => void removeExtension(e.id),
            },
          ]}
        >
          <button type="button" className="ibtn" data-size="sm" aria-label={`More for ${e.name}`}>
            <DotsThreeIcon size={18} weight="bold" />
          </button>
        </MenuButton>
        <Toggle
          label={e.name}
          on={e.on}
          onChange={(on) =>
            on && !e.allowed ? useExtensions.setState({ asking: e }) : decide(e, on)
          }
        />
      </header>
      {e.about && <p>{e.about}</p>}
      {e.may.length > 0 && (
        <ul>
          {e.may.map((may) => {
            const [Shape, text] = wishOf(may);
            return (
              <li key={may}>
                <Shape size={15} weight="light" />
                {text}
              </li>
            );
          })}
        </ul>
      )}
      {running?.settings && (
        <div className="xb ext-set">
          <Blocks id={e.id} blocks={running.settings.blocks} />
        </div>
      )}
      {running?.wrong && (
        <details className="ext-wrong">
          <summary>
            <WarningCircleIcon size={16} />
            It made a mistake
          </summary>
          <pre>{running.wrong}</pre>
        </details>
      )}
    </article>
  );
}

const about = import.meta.glob<Partial<Manifest> & Pick<Manifest, "id" | "name" | "version">>(
  "/examples/extensions/*/extension.json",
  {
    eager: true,
    import: "default",
  },
);
const code = import.meta.glob<string>("/examples/extensions/*/main.js", {
  query: "?raw",
  import: "default",
});
const EXAMPLES = Object.entries(about).map(([path, manifest]) => ({
  manifest: { by: "", about: "", home: "", ...manifest, may: manifest.may ?? [] },
  load: code[path.replace("extension.json", "main.js")],
}));

const FIRST = `// This runs as soon as you allow it. Everything it can do is explained here:
// https://zsync.eu/zoundtrack/guides/extensions.html
const panel = zt.panel("Hello", () => {
  const { song } = zt.now();
  return [
    { title: song ? song.title : "Nothing plays" },
    { button: "Say hello", icon: "sparkle", main: true, onPress: () => zt.toast("Hello!") },
  ];
});

zt.on("song", () => panel.update());
`;

export function ExtensionsPage() {
  const all = useExtensions((s) => s.all);
  const left = EXAMPLES.filter((x) => !all.some((e) => e.id === x.manifest.id));
  const own = () => {
    let id = "my-extension";
    for (let i = 2; all.some((e) => e.id === id); i++) id = `my-extension-${i}`;
    const mine = {
      id,
      name: "My extension",
      version: "1.0.0",
      by: "",
      about: "",
      home: "",
      may: [],
    };
    writeExtension(mine, FIRST).then(() => invoke("extension_folder", { id }));
  };
  return (
    <Page label="Extensions">
      {() => (
        <div className="extensions">
          <h1 className="hero">Extensions</h1>
          <p className="ext-lead">
            Small programs that teach Zoundtrack something new. They run sealed off from everything
            else, and only do what you allow.
          </p>
          <div className="ext-act">
            <Button kind="main" onClick={() => useUi.setState({ hub: "in" })}>
              Bring one in
            </Button>
            <Button disabled={demoMode} onClick={own}>
              Write your own
            </Button>
            <Button onClick={() => setup.open("extensions")}>Read the guide</Button>
          </div>
          {all.length > 0 && (
            <div className="ext-all">
              {all.map((e) => (
                <Card key={e.id} e={e} />
              ))}
            </div>
          )}
          {left.length > 0 && (
            <>
              <Head>To try</Head>
              <div className="ext-all">
                {left.map(({ manifest, load }) => (
                  <article key={manifest.id} className="ext">
                    <header>
                      <span>
                        <h3>{manifest.name}</h3>
                      </span>
                      <Button
                        disabled={demoMode}
                        onClick={async () => writeExtension(manifest, await load())}
                      >
                        Add
                      </Button>
                    </header>
                    <p>{manifest.about}</p>
                  </article>
                ))}
              </div>
            </>
          )}
          {all.length > 0 && (
            <p className="ext-end">
              <CheckIcon size={15} />
              Changed files are noticed as soon as you come back to this window.
            </p>
          )}
        </div>
      )}
    </Page>
  );
}
