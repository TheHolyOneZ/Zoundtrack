<div align="center">

<img src="images/logo.png" width="112" height="112" alt="">

# Zoundtrack

**One music player for Spotify, YouTube Music, SoundCloud and your own files.**

<a href="https://zsync.eu/zoundtrack/"><img src="https://img.shields.io/badge/website-zsync.eu%2Fzoundtrack-f0ae3c?style=flat-square&labelColor=131118" alt="Website"></a>
<a href="https://zsync.eu/zoundtrack/#download"><img src="https://img.shields.io/badge/download-Windows%20%7C%20Linux%20%7C%20macOS-f0607c?style=flat-square&labelColor=131118" alt="Download"></a>
<a href="https://zsync.eu/zoundtrack/guides/"><img src="https://img.shields.io/badge/guides-12%20tutorials-2fc4bc?style=flat-square&labelColor=131118" alt="Guides"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-6c9cf7?style=flat-square&labelColor=131118" alt="License: MIT"></a>

<br>

<img src="images/home.webp" width="900" alt="The home page with the song Night Ferry playing">

</div>

> [!IMPORTANT]
> This is an unofficial project for learning and research. Spotify, YouTube, SoundCloud, Apple and Deezer did not make it, and they don't support it. Using it may break their terms and could lead to limits on your account, so it is your own risk. [The whole notice](#educational-project-use-at-your-own-risk) is further down.

## What is this?

My music is all over the place. Playlists at Spotify, remixes that only exist on SoundCloud, songs you only find on YouTube, and a folder with files from ten years ago. I wanted all of it in one window that looks good and that I can change.

Zoundtrack is a desktop app of its own. There is no Spotify app running underneath. You can [try it in your browser](https://zsync.eu/zoundtrack/), with made-up music and no sound.

## What it can do

**Music from everywhere**
- Your Spotify playlists and likes. With Premium you log in, without it you bring them by link or with your data export.
- Likes and playlists from SoundCloud and YouTube, without a password. They stay up to date.
- Your own files, 20 kinds of them. Watch a folder, and rules sort what is new.
- One playlist takes songs from all of these places. If one of them doesn't have a song, the next one plays it.

**Made to look at**
- Twelve looks, and each one is a different app.
- Lyrics that follow the song, over the whole window or floating on your desktop.
- An overlay for games: one key brings up your music, the same key brings you back (Windows and Linux).
- Your music on Discord, if you want that: song, cover and progress, wherever it plays from.
- A small player, a ten band equalizer, and a page about what you listened to that never leaves your computer.

**Yours to change**
- Move or hide nearly everything, or build a whole window of your own in the theme maker.
- Themes are one JSON file, extensions one file of JavaScript.
- Every shortcut can be changed, and nearly everything can be undone.

![The twelve looks](images/looks.webp)

<table>
<tr>
<td width="50%"><img src="images/lyrics.webp" alt="Lyrics over the whole window"></td>
<td width="50%"><img src="images/overlay.webp" alt="The overlay over a game"></td>
</tr>
<tr>
<td width="50%"><img src="images/playlists.webp" alt="Five chosen songs in a playlist"></td>
<td width="50%"><img src="images/equalizer.webp" alt="The equalizer"></td>
</tr>
</table>

## Install

Get it from **[zsync.eu/zoundtrack](https://zsync.eu/zoundtrack/#download)** or from the [releases](https://github.com/TheHolyOneZ/Zoundtrack/releases) here.

| System | File |
|---|---|
| Windows 10 and 11 | `x64-setup.exe` |
| Any Linux | `.AppImage` |
| Debian, Ubuntu, Mint | `.deb` |
| Fedora, openSUSE | `.rpm` |
| macOS 13 and later, Apple chips | `aarch64.dmg` |
| macOS 13 and later, Intel | `x64.dmg` |

> [!NOTE]
> Windows shows a blue "Windows protected your PC" window, because I don't have a paid certificate to sign the files with. Click **More info**, then **Run anyway**. On a Mac, open **System Settings, Privacy & Security** and press **Open Anyway**. If you want to be sure the file is fine, compare it with `SHA256SUMS.txt`.

I make and use it on Linux. Windows and macOS are built and checked automatically, so if something is odd there, please [tell me](https://github.com/TheHolyOneZ/Zoundtrack/issues).

## Set it up

<img src="images/start.webp" width="720" alt="The first start asks what you listen with">

The first start asks what you listen with and goes through it with you. This is what each place needs:

| You have | What happens |
|---|---|
| **Spotify Premium** | Log in, your browser opens once. For sound from Spotify itself you also need Soloist, a small player Spotify makes, a free key, and your phone once. The app shows every step. Or let the songs play from YouTube Music and SoundCloud, then you need none of that. |
| **Spotify without Premium** | Spotify doesn't let these accounts into other players. Copy the link of a playlist and press <kbd>Ctrl</kbd> <kbd>V</kbd>, or ask Spotify for your data and drop the zip on the window. The songs play from YouTube Music or SoundCloud. |
| **YouTube Music, SoundCloud** | Switch them on and search. To get your own playlists, type the name of your profile. They play in their own players, with their ads. |
| **Your own files** | Drop them on the window, or choose a folder. |
| **Apple Music, Deezer** | Paste the link of a playlist to bring it over. |

[First steps](https://zsync.eu/zoundtrack/guides/start.html) and [Spotify, step by step](https://zsync.eu/zoundtrack/guides/spotify.html) have pictures of everything.

### Good to know

| Keys | |
|---|---|
| <kbd>Ctrl</kbd> <kbd>K</kbd> | Search songs, playlists and everything the app can do |
| <kbd>Ctrl</kbd> <kbd>V</kbd> | Open what you copied: a link, a theme, a list of songs |
| <kbd>L</kbd> | Lyrics |
| <kbd>E</kbd> | Equalizer |
| <kbd>M</kbd> | Small player |
| <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>J</kbd> | Overlay for games, once you switched it on |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>0</kbd> | The usual look again, if you got lost |
| <kbd>?</kbd> | All the others, and change them |

Closing the window leaves the music on, and Zoundtrack waits in the tray. You can switch that off in the settings.

## Make a theme

Copy this, go to Zoundtrack and press <kbd>Ctrl</kbd> <kbd>V</kbd>:

```json
{
  "zoundtrack": 1,
  "kind": "theme",
  "name": "Tangerine",
  "base": "blocks",
  "colors": ["#ff8a3d", "#ffd36b", "#e0457b"],
  "ground": "#1c0f14"
}
```

<img src="images/tangerine.webp" width="720" alt="Zoundtrack with the theme from above">

That is a whole theme. From here you can add letters, corners, a picture, your own arrangement of the window, another overlay, and CSS for everything else. Or press **Settings, Look, Make your own** and the app writes the file while you click.

[Make a theme](https://zsync.eu/zoundtrack/guides/themes.html) explains every part and has twelve recipes. Five finished ones are in [`examples/themes`](examples/themes).

## Write an extension

**Settings, Extensions, Write your own** makes a folder with two files. `extension.json` says what it is called and what it may do:

```json
{
  "id": "my-extension",
  "name": "Only some more",
  "version": "1.0.0",
  "may": ["control"]
}
```

And `main.js` is the program. This one stops the music after a number of songs:

```js
let left = 0;
const panel = zt.panel("Only some more", () => [
  { text: left ? `Stops after ${left} more` : "Plays on and on", big: true },
  { row: [1, 3, 5].map((n) => ({ button: String(n), onPress: () => { left = n; panel.update(); } })) },
], { icon: "timer" });

zt.on("song", () => {
  if (left && --left === 0) zt.player.pause();
  panel.update();
});
```

Save, go back to the window, switch it on. Extensions run sealed off from everything else. They can't see your login or your files, and people are asked before one may do something.

They can add panels, pages, buttons, parts of home, bars at the edge of the window and shelves in the overlay, draw on a canvas, read lyrics, and talk to addresses the user allowed. [Write an extension](https://zsync.eu/zoundtrack/guides/extensions.html) has a tutorial, every function, and twelve recipes. Seven finished ones are in [`examples/extensions`](examples/extensions), and [`zoundtrack.d.ts`](examples/extensions/zoundtrack.d.ts) teaches your editor all of it.

<img src="images/extension.webp" width="720" alt="An extension that draws a light show in the pane on the right">

## Privacy

No account with me, no statistics, no crash reports. Your login lies in the password store of your system. What you listened to stays on your computer.

These get asked, because it doesn't work without them: Spotify, YouTube and SoundCloud for what you use there, [LRCLIB](https://lrclib.net) for lyrics (title, artist, album and length of a song), and Deezer for covers of songs that came in without one. Extensions only reach addresses you allowed.

Discord only hears about your music if you switch that on. Then the Discord app on your computer gets the song that plays: title, artist, album, cover, link and how far it is, and shows it to others.

## Build it yourself

You need [Rust](https://rustup.rs), [Node](https://nodejs.org) 24, [pnpm](https://pnpm.io) and [what Tauri needs](https://tauri.app/start/prerequisites/). On Linux also the headers of ALSA and D-Bus (`libasound2-dev` and `libdbus-1-dev` on Debian and Ubuntu).

```sh
git clone https://github.com/TheHolyOneZ/Zoundtrack.git
cd Zoundtrack
pnpm install
pnpm app
```

`pnpm app` starts it and shows your changes at once. `pnpm app:build` makes the installers for your system. `pnpm dev` only opens the window in a browser, with made-up music.

| Folder | |
|---|---|
| `src` | The window, React and TypeScript |
| `src-tauri` | The app around it: windows, keys, files, login |
| `crates/zt-engine` | Reads the library at Spotify, in a process of its own |
| `crates/zt-soloist` | Controls Spotify's player, equalizer, spectrum |
| `crates/zt-files` | Plays your own files |
| `crates/zt-lyrics` | Finds lyrics and their timing |
| `crates/zt-finder` | Finds songs on YouTube Music and SoundCloud, reads public links |
| `examples` | Themes and extensions |

Found a mistake, or have an idea? Open an [issue](https://github.com/TheHolyOneZ/Zoundtrack/issues). Please don't send anything that downloads songs, unlocks paid features or gets around copy protection. That won't become part of this.

## Educational project, use at your own risk

Zoundtrack is an unofficial, non-commercial project for learning and research. It is not made, approved or supported by Spotify, YouTube, SoundCloud, Apple or Deezer.

- Using it may break the terms of these services and could lead to limits on your accounts. You use it at your own risk.
- It needs your own Premium account to play music from Spotify.
- It does not download songs, does not block ads and does not unlock paid features.
- Playback can stop working at any time, for some accounts or for everyone. Spotify already refuses it for newer accounts.
- The software comes without any warranty, see [LICENSE](LICENSE).

Songs from YouTube and SoundCloud are off until you say yes to them. They play in the official players of both services, which stay visible and show their ads. Still, both don't want this: SoundCloud's terms do not allow mixing its music with other services in one player. YouTube's terms do not allow apps that replace YouTube, or asking its website the way a browser does, which Zoundtrack does to find songs.

Playlists that come in by link are read from the public pages: the names of the songs, never the music.

Read the terms and decide for yourself: [Spotify](https://www.spotify.com/legal/), [YouTube](https://www.youtube.com/t/terms), [SoundCloud](https://soundcloud.com/terms-of-use), [Apple](https://www.apple.com/legal/internet-services/itunes/), [Deezer](https://www.deezer.com/legal/cgu). All names belong to their owners and are only used here to say what the app connects to. All covers and artists in the pictures are made up.

## License

[MIT](LICENSE). These parts have their own:

| Part | License |
|---|---|
| [Symphonia](https://github.com/pdeljanov/Symphonia) and symphonia-opus, which read music files | MPL 2.0, used unchanged |
| The fonts Hanken Grotesk, Red Hat Display, Bricolage Grotesque, Montserrat, Anybody, Big Shoulders, Newsreader, Nunito, Caveat, Exo 2, JetBrains Mono, Pixelify Sans, Arimo, Jersey 20 and Press Start 2P | SIL Open Font License 1.1 |

[librespot](https://github.com/librespot-org/librespot) reads the library at Spotify and is MIT too. Lyrics come from [LRCLIB](https://lrclib.net). Soloist belongs to Spotify and is not part of this project, the app loads it from Spotify when you ask for it. The players of YouTube and SoundCloud belong to them and come from their own servers.
