import { useUi } from "./ui";

export function wantWeb(then: () => void) {
  if (useUi.getState().web) return then();
  useUi.setState({
    prompt: {
      title: "Play from YouTube and SoundCloud?",
      about:
        "Zoundtrack can look for songs there and play them in the official players of both services. The players stay visible and show their ads. YouTube and SoundCloud do not want them inside of an app like this one, so it is your decision and your own risk. You can switch it off in the settings.",
      yes: "Yes, play from there",
      run: () => {
        const { places } = useUi.getState();
        const some = places.some((p) => p !== "spotify");
        useUi.setState({ web: true, places: some ? places : [...places, "youtube", "soundcloud"] });
        then();
      },
    },
  });
}
