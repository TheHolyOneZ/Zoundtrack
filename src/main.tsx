import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./styles/index.css";

const root = createRoot(document.getElementById("root")!);

if ("zoundtrackWords" in globalThis)
  import("./app/Words").then(({ WordsWindow }) => root.render(<WordsWindow />));
else if ("zoundtrackOverlay" in globalThis)
  import("./app/Overlay").then(({ OverlayWindow }) => root.render(<OverlayWindow />));
else root.render(<App />);
