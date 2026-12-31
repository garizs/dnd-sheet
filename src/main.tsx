import "@garizs/dnd-ui/components.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startUpdates } from "./updates";
import App from "./App";
import "@garizs/dnd-ui/base.css";
import "@garizs/dnd-ui/table.css";
import "./styles.css";
import "./mobile.css";
import { setArtSource } from "@garizs/dnd-ui/drawings";
import { SessionProvider } from "@garizs/dnd-vtt-client";

setArtSource(import.meta.env.BASE_URL + "assets/");
if (import.meta.env.PROD) startUpdates();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider><App /></SessionProvider>
  </StrictMode>,
);
