import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "@spottie/ui/i18n";
import { initAnalytics } from "@spottie/ui";
import { Landing } from "./Landing";

initAnalytics("landing");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
