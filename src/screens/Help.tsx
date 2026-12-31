import { ArrowRightIcon } from "@phosphor-icons/react";
import { Guided, Part, showPart, useFits, useLooking } from "@/components/Guided";
import { Shortcuts } from "@/components/Shortcuts";
import { Button } from "@/components/ui";
import { keysNow } from "@/lib/actions";
import { go, type Route } from "@/lib/nav";
import { canOverlay } from "@/lib/overlay";
import { makeTheme } from "@/lib/own-themes";
import { useUi } from "@/lib/ui";
import { keys, system } from "@/lib/window";
import { openFloatLook } from "@/lib/words";
import { Page } from "./parts";

type Entry = [question: string, answer: string, show?: [text: string, run: () => void]];
const open = (route: Route) => () => go(route);
const toPart = (title: string) => () => {
  showPart(title);
  go({ at: "settings" });
};
const ui = useUi.getState().set;
const press = (id: string, or: string) => keysNow(id) || or;

const help = (): [title: string, all: Entry[]][] => [
  [
    "Music",
    [
      [
        "I have no Spotify Premium. What can I do?",
        "Spotify turns accounts without Premium away from players like this one, so logging in does not work. Your playlists still get here: paste their links, or drop the zip from “Download your data” at Spotify. They play from YouTube Music or SoundCloud, in the official players and with their ads.",
        ["Where music comes from", toPart("Where music comes from")],
      ],
      [
        "How do I get my SoundCloud or YouTube in here?",
        "Settings, Accounts, Connect. You only type your name, there is no password. Likes from SoundCloud and public playlists from both come in and stay up to date. For private things of YouTube there is Google's export, the same window says how.",
        ["Connect", () => ui({ linking: { place: "soundcloud", text: "" } })],
      ],
      [
        "A song plays the wrong version",
        "Right-click it, then “Play from another place”. You see every version that was found and choose the right one. Zoundtrack remembers it.",
      ],
      [
        "How do I add my own files?",
        "Drag files, videos or whole folders into the window and let go over the place where they belong. MP3, FLAC, OGG, Opus, WAV, M4A, AIFF, MP4, MKV and more. The files themselves never change.",
        ["My files", open({ at: "library", id: "files" })],
      ],
      [
        "Can new music come in by itself?",
        "Yes. Choose a folder that Zoundtrack looks into, and write rules such as “when the genre contains dub, put it into Sunday”. Each folder can also be a playlist of its own.",
        ["Folders and rules", open({ at: "folders" })],
      ],
      [
        "Why does Spotify's sound need my phone once?",
        "Spotify's player takes its login from a Spotify app. After that one time it is never needed again.",
      ],
      [
        "Where does the equalizer work?",
        system === "Linux"
          ? "For everything that plays, with PipeWire. Drag the points, the curve is what you hear. “Keep this sound” in its menu gives it a name."
          : `On ${system} it works for your own files. The players of Spotify, YouTube and SoundCloud give no way to change their sound here.`,
        ["Equalizer", () => ui({ equalizer: true })],
      ],
      [
        "Can I choose music while I play a game?",
        canOverlay
          ? "Yes: switch on the overlay in the settings. One key brings up your queue, playlists and search over the game, and the same key brings you back. The settings change the key, and whether it fills the screen, stands at the bottom or at one side."
          : "On Windows and Linux one key brings up the music over a game. On a Mac that is not possible yet.",
        canOverlay
          ? ["Overlay for games", toPart("Overlay for games")]
          : ["Settings", open({ at: "settings" })],
      ],
      [
        "Can I repeat only a part of a song?",
        `Press ${press("loop", "the button in the three dots")} where it begins, again where it ends, and once more to stop. The three dots in the player have it too, next to speed and sleep timer.`,
      ],
    ],
  ],
  [
    "Playlists",
    [
      [
        "Can one playlist have songs from everywhere?",
        "Yes. Playlists on this computer take songs from Spotify, YouTube, SoundCloud and your own files. Playlists at Spotify only take songs from Spotify, for anything else you get a copy here.",
        ["Playlists", open({ at: "library", id: "playlists" })],
      ],
      [
        "How do I change many songs at once?",
        `Click one, then another one with Shift. ${keys("Ctrl")} adds single ones, ${keys("Ctrl A")} takes all. Then drag them, right-click them, or use the bar above the player.`,
      ],
      [
        "How do I rename a playlist?",
        "Open it with a double click, then double-click its name. F2 works too.",
      ],
      [
        "I deleted something by mistake",
        `Press Undo in the message, or ${press("undo", "Undo")}. Everything that takes something away can be undone.`,
      ],
      [
        "How do I bring playlists from another service?",
        `Copy the link and press ${keys("Ctrl V")} anywhere in Zoundtrack. Spotify, YouTube, SoundCloud, Apple Music and Deezer work, and so do tables, m3u files and plain lists of names.`,
        ["Bring in", () => ui({ hub: "in" })],
      ],
      [
        "How do I send a playlist to a friend?",
        "Right-click it, then “Give away”. A code fits into every chat, and your friend pastes it into Zoundtrack.",
        ["Give away", () => ui({ hub: "out" })],
      ],
      [
        "What are mixes?",
        "Lists that fill themselves from rules, for example “liked long ago, not played for months”.",
        ["Mixes", open({ at: "library", id: "mixes" })],
      ],
    ],
  ],
  [
    "Lyrics",
    [
      [
        "The lyrics are wrong or missing",
        `Open them${keysNow("lyrics") ? ` with ${keysNow("lyrics")}` : ""}. At the top you can choose other versions, or move them a little earlier or later. Zoundtrack remembers it for this song.`,
        ["Lyrics", () => ui({ stage: true })],
      ],
      [
        "Can they stay on top of other windows?",
        "Yes: the three dots in the player, then “Lyrics on the desktop”. Clicks go through the words to whatever lies below. Only the short line under them can be touched: move the mouse there and it opens, to move them, make them larger, skip songs or close them.",
        ["Lyrics on the desktop", () => openFloatLook()],
      ],
      [
        "Can they look different on the desktop?",
        "Yes. The settings have eight ready looks, and letters, color, background, lines and side for your own one. The brush in the bar under the words brings you there.",
        ["Choose a look", () => openFloatLook()],
      ],
    ],
  ],
  [
    "Your own Zoundtrack",
    [
      [
        "Can I move or hide things?",
        "Nearly everything: parts of home, buttons of the player, places in the navigation, and the pane next to the page.",
        ["Arrange", () => ui({ arranging: true })],
      ],
      [
        "How do I make a theme?",
        "Start from any look, then change colors, letters, corners, the picture, and even the whole arrangement. You see everything at once.",
        ["Make a theme", () => makeTheme()],
      ],
      [
        "How do I give a theme or an extension to somebody?",
        "As a code for a chat, or as a file. The other person pastes the code or drops the file into Zoundtrack.",
        ["Give away", () => ui({ hub: "out" })],
      ],
      [
        "What are extensions?",
        "Small programs that add something: notes for songs, a page about your year, moving pictures. They run sealed off and ask before they may do anything.",
        ["Extensions", open({ at: "extensions" })],
      ],
      [
        "I closed the window, and the music goes on",
        `Zoundtrack waits in the tray, next to the clock. Its icon there brings the window back or ends it${keysNow("quit") ? `, and ${keysNow("quit")} ends it at once` : ""}. The settings can change that.`,
        ["Window and start", toPart("Window and start")],
      ],
      [
        "The window looks broken",
        `Press ${keys("Ctrl Shift 0")}. The usual look is back, and Undo in the message brings yours back. If even that does not work, start “zoundtrack --safe”.`,
      ],
    ],
  ],
  [
    "Your data",
    [
      [
        "What leaves this computer?",
        "Spotify hears what you play from there. For lyrics, title, artist, album and length of a song go to LRCLIB. If you switched them on, YouTube Music and SoundCloud are asked for songs by title and artist, and Deezer for missing covers. Nothing about you, and extensions only reach addresses you allowed.",
      ],
      [
        "Where is my login?",
        `In the password store of ${system}, nowhere else. Playlists, tags, themes and your listening stay in Zoundtrack's own folder.`,
      ],
      [
        "How do I take everything to a new computer?",
        "Save a backup, and drop the file on Zoundtrack there. Logins and music files are not in it.",
        ["Save a backup", () => ui({ hub: "out" })],
      ],
    ],
  ],
];

function Answer({ entry: [question, answer, show] }: { entry: Entry }) {
  const looking = useLooking().length > 0;
  if (!useFits(question, answer)) return null;
  return (
    <details open={looking || undefined}>
      <summary>{question}</summary>
      <p>{answer}</p>
      {show && (
        <Button onClick={show[1]}>
          {show[0]}
          <ArrowRightIcon size={15} />
        </Button>
      )}
    </details>
  );
}

export function HelpPage() {
  const own = useUi((s) => s.keys);
  return (
    <Page label="Help">
      {() => (
        <Guided title="Help" placeholder="Find an answer">
          {help().map(([title, all]) => (
            <Part key={title} name={title}>
              {all.map((entry) => (
                <Answer key={entry[0]} entry={entry} />
              ))}
            </Part>
          ))}
          <Part
            name="Shortcuts"
            also="keys keyboard"
            side={
              Object.keys(own).length > 0 && (
                <Button kind="quiet" onClick={() => ui({ keys: {} })}>
                  All usual keys again
                </Button>
              )
            }
          >
            <Shortcuts />
          </Part>
        </Guided>
      )}
    </Page>
  );
}
