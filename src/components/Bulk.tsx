import {
  HeartIcon,
  ListPlusIcon,
  PlayIcon,
  PlaylistIcon,
  QueueIcon,
  TagIcon,
  XIcon,
} from "@phosphor-icons/react";
import { count, length } from "@/lib/format";
import { usePlayer } from "@/lib/player";
import { selectNone, useSelected } from "@/lib/select";
import { useUi } from "@/lib/ui";
import { addAll, likeAll, targets } from "./songMenu";
import { Button, IconButton, MenuButton } from "./ui";

export function Bulk() {
  const { songs, extra } = useSelected();
  const liked = usePlayer((s) => s.liked);
  if (songs.length < 2) return null;
  const loved = songs.every((s) => liked.has(s.id));
  return (
    <section className="bulk glass-live" aria-label="Selected songs">
      <p>
        <b>{count(songs.length, "song")}</b>
        <span>{length(songs.reduce((n, s) => n + s.seconds, 0))}</span>
      </p>
      <Button kind="main" onClick={() => usePlayer.getState().play(songs, 0, false)}>
        <PlayIcon size={14} weight="fill" />
        Play
      </Button>
      <MenuButton items={() => targets(songs)}>
        <Button>
          <PlaylistIcon size={17} weight="light" />
          Add to playlist
        </Button>
      </MenuButton>
      <span className="bulk-more">
        <IconButton label="Play next" onClick={() => addAll(songs, true)}>
          <QueueIcon size={19} weight="light" />
        </IconButton>
        <IconButton label="Add to queue" onClick={() => addAll(songs, false)}>
          <ListPlusIcon size={19} weight="light" />
        </IconButton>
        <IconButton
          label={loved ? "Take the hearts away" : "Like all"}
          onClick={() => likeAll(songs)}
        >
          <HeartIcon size={19} weight={loved ? "fill" : "light"} />
        </IconButton>
        <IconButton
          label="Tags for all"
          onClick={() => useUi.getState().set({ keeping: { songs } })}
        >
          <TagIcon size={19} weight="light" />
        </IconButton>
        {extra.map((x) => (
          <IconButton key={x.text} label={x.text} onClick={() => x.run(songs)}>
            {x.icon}
          </IconButton>
        ))}
      </span>
      <IconButton size="sm" label="Select nothing (Esc)" onClick={selectNone}>
        <XIcon size={16} />
      </IconButton>
    </section>
  );
}
