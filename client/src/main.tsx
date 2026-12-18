import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { TooltipProvider } from "./ui";
import { applyMeta } from "./components/draft/draftLogic";
import "./ui/tokens.css";
import "./styles.css";
import "./draft.css";
import "./spine.css";
import "./priority.css";
import "./app.css";
import "./gvg.css";
import "./history.css";
import "./arena.css";
import "./admin.css";
import "./layout.css";

// Elementos/classes novos (ex.: Éter) vêm do servidor; se ele demorar, abre assim mesmo.
const meta = fetch("/api/meta").then((r) => (r.ok ? r.json() : null)).then(applyMeta).catch(() => {});
const wait = new Promise((r) => setTimeout(r, 1500));
Promise.race([meta, wait]).finally(() =>
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <TooltipProvider>
        <App />
      </TooltipProvider>
    </StrictMode>,
  ),
);
