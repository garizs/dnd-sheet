import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startUpdates } from "./updates";
import App from "./App";
import "./styles.css";
import "./mobile.css";
import { SessionProvider } from "@garizs/dnd-vtt-client";

if (import.meta.env.PROD) startUpdates();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider><App /></SessionProvider>
  </StrictMode>,
);
