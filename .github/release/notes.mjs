import { readFileSync } from "node:fs";

const REPOSITORY = process.env.GITHUB_REPOSITORY ?? "TheHolyOneZ/Zoundtrack";
const COMMIT = process.env.GITHUB_SHA ?? "main";
const SITE = "https://zsync.eu/zoundtrack/";
const picture = (name, width, alt) =>
  `<img src="https://raw.githubusercontent.com/${REPOSITORY}/${COMMIT}/images/${name}.webp" width="${width}" alt="${alt}">`;

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

const CHANGES = {
  "0.1.0": `
<div align="center">

${picture("home", 860, "The home page of Zoundtrack")}

**One music player for Spotify, YouTube Music, SoundCloud and your own files.**

[Website](${SITE}) · [Try it in your browser](${SITE}#start) · [Guides](${SITE}guides/)

</div>

This is the first release. It can do this:

- **Music from everywhere.** Your Spotify library with Premium, or your playlists by link without it. Likes and playlists from SoundCloud and YouTube without a password. Your own files in 20 kinds. All of it fits into one playlist.
- **Twelve looks,** from a room lit by the cover to a newspaper, and a theme maker for your own.
- **Lyrics that follow the song,** over the whole window or floating on your desktop.
- **An overlay for games.** One key brings up your music over a game, on Windows and Linux.
- **Extensions.** One file of JavaScript adds panels, pages and buttons. Seven examples are in the app.
- **And for every day:** a ten band equalizer, a small player, mixes that fill themselves, folders with rules, a sleep timer, shortcuts you can change, and undo for everything.

<table><tr>
<td>${picture("lyrics", 420, "Lyrics over the whole window")}</td>
<td>${picture("overlay", 420, "The overlay over a game")}</td>
</tr></table>
`,
};

const FILES = `
## Which file do I need?

| System | File |
|---|---|
| Windows 10 and 11 | \`Zoundtrack_${version}_x64-setup.exe\` |
| Any Linux | \`Zoundtrack_${version}_amd64.AppImage\` |
| Debian, Ubuntu, Mint | \`Zoundtrack_${version}_amd64.deb\` |
| Fedora, openSUSE | \`Zoundtrack-${version}-1.x86_64.rpm\` |
| macOS 13 and later, Apple chips | \`Zoundtrack_${version}_aarch64.dmg\` |

The \`.msi\` is for managed computers.

Windows shows a blue warning, because I don't have a paid certificate to sign the files with. Click **More info**, then **Run anyway**. On a Mac, open **System Settings, Privacy & Security** and press **Open Anyway**. The checksums are in \`SHA256SUMS.txt\`.

I use it on Linux every day. Windows and macOS are built and checked automatically, so [tell me](https://github.com/${REPOSITORY}/issues) if something is odd there.

> An unofficial project for learning and research, not made or supported by Spotify, YouTube, SoundCloud, Apple or Deezer. Using it may break their terms and could lead to limits on your account. You use it at your own risk.
`;

const changes = CHANGES[version]?.trim();
if (!changes) throw new Error(`There is no release text for ${version}`);
process.stdout.write(`${changes}\n${FILES}`);
