// API local do bot de builds.  npm start  ->  http://localhost:8777
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultTarget, ensureData, heroList, updateData } from "./data.js";
import { parseGear } from "./gear.js";
import { optimizeMany } from "./optimizer.js";

const PORT = Number(process.env.PORT || 8777);
const CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
const state = { items: [], owned: [], file: null, skipped: 0 };

function summary() {
  const count = (key) => state.items.reduce((acc, it) => ((acc[it[key]] = (acc[it[key]] || 0) + 1), acc), {});
  return {
    file: state.file,
    total: state.items.length,
    plus15: state.items.filter((i) => i.enhance >= 15).length,
    equipped: state.items.filter((i) => i.equippedBy).length,
    skipped: state.skipped,
    bySlot: count("slot"),
    bySet: count("set"),
    owned: state.owned,
  };
}

const app = express();
app.use("/api/gear", express.raw({ type: "*/*", limit: "50mb" }));
app.use(express.json({ limit: "10mb" }));

app.get("/api/heroes", (_req, res) => res.json(heroList()));
app.get("/api/target/:code", (req, res) => res.json(defaultTarget(req.params.code)));
app.get("/api/gear", (_req, res) => res.json(summary()));

app.post("/api/gear", (req, res) => {
  try {
    const { items, owned, skipped } = parseGear(req.body);
    Object.assign(state, { items, owned, skipped, file: decodeURIComponent(req.get("X-File-Name") || "gear.txt") });
    res.json(summary());
  } catch (e) {
    res.status(400).json({ error: `Não consegui ler o arquivo: ${e.message}` });
  }
});

app.post("/api/optimize", (req, res) => {
  if (!state.items.length) return res.status(400).json({ error: "Envie um arquivo de gear primeiro." });
  const { targets = [], options = {} } = req.body || {};
  res.json({ results: optimizeMany(targets, state.items, options) });
});

app.post("/api/update-data", async (_req, res) => res.json(await updateData()));

// Em produção o próprio backend serve o build do React.
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, "index.html")));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

await ensureData();
app.listen(PORT, "127.0.0.1", () => console.log(`Bot de builds rodando em http://localhost:${PORT}`));
