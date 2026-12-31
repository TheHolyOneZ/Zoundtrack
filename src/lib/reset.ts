import { useExtensions } from "@/ext/host";
import { USUAL } from "./layout";
import { useThemes } from "./own-themes";
import { toast, useUi } from "./ui";

export function resetLook() {
  const { theme, own, mood, layout } = useUi.getState();
  const { running } = useExtensions.getState();
  useThemes.setState({ draft: null, before: null });
  useUi.setState({ theme: "room", own: null, mood: "cover", layout: USUAL, arranging: false });
  useExtensions.setState({
    running: Object.fromEntries(
      Object.entries(running).map(([id, r]) => [id, { ...r, style: "", strips: [] }]),
    ),
  });
  toast("Everything looks like on the first day. Your themes are still in the settings.", {
    text: "Undo",
    run: () => {
      useUi.setState({ theme, own, mood, layout });
      useExtensions.setState({ running });
    },
  });
}
