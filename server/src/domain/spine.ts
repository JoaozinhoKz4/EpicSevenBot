// Animações dos personagens (Spine 3.8) e ícones de rosto, espelhados das builds do Takinha Flix.
// O navegador só fala com o bot local: os arquivos são baixados uma vez e ficam em data/spine/.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./data.js";

const BASE = "https://epicseven.takinhaflix.com";
const SPINE_DIR = path.join(DATA_DIR, "spine");
const MANIFEST_FILE = path.join(SPINE_DIR, "animations.json");
const MANIFEST_MAX_AGE = 24 * 3600 * 1000;
const FILE_RE = /^[\w-]+\.(json|atlas|webp|png)$/;
const RIG_RE = /^[\w-]{2,40}$/;

let manifest = null;
let manifestLoad = null;

async function download(url) {
  const r = await fetch(url, { headers: { "User-Agent": "e7-gear-bot/0.3" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Manifesto: qual rig cada herói usa, animações e peles. Atualiza uma vez por dia. */
async function loadManifest() {
  if (manifest && Date.now() - manifest.loadedAt < MANIFEST_MAX_AGE) return manifest;
  if (manifestLoad) return manifestLoad;
  manifestLoad = (async () => {
    const fresh = fs.existsSync(MANIFEST_FILE) && Date.now() - fs.statSync(MANIFEST_FILE).mtimeMs < MANIFEST_MAX_AGE;
    if (!fresh) {
      try {
        const buf = await download(`${BASE}/static/animations.json`);
        JSON.parse(buf.toString("utf8"));
        fs.mkdirSync(SPINE_DIR, { recursive: true });
        fs.writeFileSync(MANIFEST_FILE, buf);
      } catch (e) {
        if (!fs.existsSync(MANIFEST_FILE)) throw e; // sem rede e sem cópia: não há o que fazer
        console.warn("Manifesto de animações não atualizado:", e.message);
      }
    }
    const raw = JSON.parse(fs.readFileSync(MANIFEST_FILE, "utf8"));
    manifest = { raw, loadedAt: Date.now() };
    return manifest;
  })().finally(() => {
    manifestLoad = null;
  });
  return manifestLoad;
}

/** Só o necessário para o navegador: herói -> {rig, animação, pele, versão}. */
export async function spineManifest() {
  const { raw } = await loadManifest();
  const out: Record<string, any> = {};
  for (const [code, rig] of Object.entries(raw.por_heroi || {})) {
    const r = raw.rigs?.[rig];
    if (!r) continue;
    const anims = r.animacoes || [];
    const skins = r.peles || [];
    out[code] = {
      rig,
      v: r.v || "",
      animation: anims.includes("idle") ? "idle" : anims[0] || null,
      // A pele "default" tem o corpo sem o rosto; "normal" é a expressão neutra.
      skin: skins.includes("normal") ? "normal" : undefined,
    };
  }
  return out;
}

/** Caminho local de um arquivo do rig, baixando se ainda não tiver. */
export async function spineFile(rig, file) {
  if (!RIG_RE.test(rig) || !FILE_RE.test(file)) return null;
  const local = path.join(SPINE_DIR, rig, file);
  if (!fs.existsSync(local)) {
    const buf = await download(`${BASE}/assets/spine/${rig}/${file}`);
    fs.mkdirSync(path.dirname(local), { recursive: true });
    fs.writeFileSync(local, buf);
  }
  return local;
}

/** Fontes do ícone de rosto, na ordem de preferência. */
export const iconSources = (code) => [
  `${BASE}/assets/icons/rosto_${code}.webp`,
  `https://static-pubcomm.onstove.com/event/live/epic7/guide/images/hero/${code}_s.png`,
];
