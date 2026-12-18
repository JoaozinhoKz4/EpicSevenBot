import { StrictMode } from "react";
// CSS global primeiro: os CSS Modules das telas, importados pelo App, vêm depois.
import "./ui/tokens.css";
import "./styles.css";
import "./draft.css";
import "./spine.css";
import "./priority.css";
import "./app.css";
import "./history.css";
import "./admin.css";
import "./layout.css";
import { createRoot } from "react-dom/client";
import App from "./App";
import { catalogApi } from "./api";
import { TooltipProvider } from "./ui";
import { applyMeta } from "./components/draft/draftLogic";

// Elementos/classes novos (ex.: Éter) vêm do servidor; se ele demorar, abre assim mesmo.
const meta = catalogApi.meta().then(applyMeta).catch(() => {});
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
