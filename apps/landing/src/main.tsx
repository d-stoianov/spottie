import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "@spottie/ui/i18n";
import { Landing } from "./Landing";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
