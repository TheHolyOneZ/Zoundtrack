import { THEMES } from "@/themes";
import { flag } from "./flags";
import { LOOKS, type Look, type LookId } from "./looks";
import { useTheme, useWorn } from "./own-themes";
import { type LyricStyle, useUi } from "./ui";

export function useLook(): Look {
  const chosen = useUi((s) => s.look);
  const theme = useTheme();
  const own = useWorn()?.look;
  const wanted = LOOKS[(flag("look") ?? "") as LookId]?.look;
  const look =
    wanted ?? chosen ?? own ?? LOOKS[THEMES.find((t) => t.id === theme)?.look ?? "night"].look;
  const style = flag("stage") as LyricStyle | "" | null;
  return style && !chosen ? { ...look, style } : look;
}
