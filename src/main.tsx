import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App";
import { installIosShell } from "./ios-shell";
import { installTapSounds } from "./lib/tap-sound";
import { tapSoundsEnabled } from "./store";
import "./styles.css";

registerSW({ immediate: true });
installIosShell();
installTapSounds(tapSoundsEnabled);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
