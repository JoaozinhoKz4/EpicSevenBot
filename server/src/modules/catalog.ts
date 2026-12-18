// Dados públicos do jogo (iguais para todas as contas): heróis, tipos, artefatos, ícones e animações.
import { Controller, Get, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import type { MetaInfo } from "../../../shared/api.js";
import fs from "node:fs";
import path from "node:path";
import { heroList, loadHeroes, updateData } from "../domain/data.js";
import { loadArtifacts, resetArtifacts } from "../domain/extras.js";
import { resetGvg } from "../domain/gvg/index.js";
import { classList, elementList, loadCatalog } from "../domain/heroes.js";
import { DATA_DIR } from "../domain/paths.js";
import { iconSources, spineFile, spineManifest } from "../domain/spine.js";
import { AdminOnly, Public } from "../common/auth.js";

const ICON_DIR = path.join(DATA_DIR, "icons");
const okCode = (c: string) => /^[a-z0-9_]{2,20}$/i.test(c);

/** Baixa a primeira imagem que responder e guarda em `dir/<nome>.<ext>`. */
async function cachedImage(dir: string, name: string, urls: string[], timeoutMs = 15000): Promise<string | null> {
  const hit = ["webp", "png"].map((e) => path.join(dir, `${name}.${e}`)).find((f) => fs.existsSync(f));
  if (hit) return hit;
  for (const url of urls) {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
    const type = r?.headers.get("content-type") || "";
    if (!r?.ok || !/image/.test(type || url)) continue;
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.${/webp/.test(type || url) ? "webp" : "png"}`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return file;
  }
  return null;
}

const sendImage = (res: Response, file: string | null, maxAge = 604800) =>
  file ? res.set("Cache-Control", `public, max-age=${maxAge}`).sendFile(file) : res.status(404).end();

@Public()
@Controller("api")
export class CatalogController {
  @Get("heroes")
  heroes() {
    return heroList();
  }

  // Tipos (elementos e classes) que o app mostra: os conhecidos + qualquer um novo que veio nos dados.
  @Get("meta")
  meta(): MetaInfo {
    const list = heroList();
    const cat = loadCatalog();
    return {
      elements: elementList(list.map((h: any) => h.attribute)),
      classes: classList(list.map((h: any) => h.role)),
      catalog: { source: cat.source, collected: cat.collected, newHeroes: list.filter((h: any) => h.isNew).map((h: any) => h.name) },
    };
  }

  @Get("artifacts")
  artifacts(@Res({ passthrough: true }) res: Response) {
    res.set("Cache-Control", "public, max-age=3600");
    return loadArtifacts().map(({ name, rarity, role, stats }: any) => ({ name, rarity, role, stats }));
  }

  // Ícone do elemento (do EpicSevenBuilds), com cache em data/icons/elements.
  @Get("element-icon/:el")
  async elementIcon(@Param("el") raw: string, @Res() res: Response) {
    const el = String(raw).toLowerCase();
    if (!/^[a-z]{2,16}$/.test(el)) return res.status(400).end();
    const file = await cachedImage(path.join(ICON_DIR, "elements"), el, [
      `https://epicseven.takinhaflix.com/assets/icons/img_cm_icon_prom${el}.webp`,
      `https://epicseven.takinhaflix.com/static/jogo/img_cm_icon_prom${el}.webp`,
    ]).catch(() => null);
    sendImage(res, file);
  }

  // Ícone de herói (rosto): baixa uma vez e guarda em data/icons.
  @Get("icon/:code")
  async icon(@Param("code") code: string, @Res() res: Response) {
    if (!okCode(code)) return res.status(400).end();
    const file = await cachedImage(ICON_DIR, code, [...iconSources(code), loadHeroes()[code]?.iconSrc].filter(Boolean)).catch(() => null);
    sendImage(res, file);
  }

  // Ícone de artefato: baixa uma vez e guarda em data/icons/artifacts.
  @Get("artifact-icon/:code")
  async artifactIcon(@Param("code") code: string, @Res() res: Response) {
    if (!okCode(code)) return res.status(400).end();
    const file = await cachedImage(path.join(ICON_DIR, "artifacts"), code, [
      `https://epicseven.takinhaflix.com/assets/icons/artifact_${code}_ico.webp`,
      `https://e7gw.xyz/img/artifacts/${code}.png`,
    ]).catch(() => null);
    sendImage(res, file);
  }

  // Animações Spine dos personagens (arquivos espelhados com cache em data/spine).
  @Get("spine/manifest")
  async manifest(@Res({ passthrough: true }) res: Response) {
    try {
      const m = await spineManifest();
      res.set("Cache-Control", "public, max-age=3600");
      return m;
    } catch (e) {
      console.warn("Animações indisponíveis:", (e as Error).message);
      return {};
    }
  }

  @Get("spine/rig/:rig/:file")
  async spine(@Param("rig") rig: string, @Param("file") file: string, @Res() res: Response) {
    try {
      const f = await spineFile(rig, file);
      if (!f) return res.status(400).end();
      res.set("Cache-Control", "public, max-age=2592000").sendFile(f);
    } catch {
      res.status(404).end();
    }
  }
}

@Controller("api")
export class DataUpdateController {
  /** Baixa de novo heróis, builds do Samuh e artefatos (dados globais: só admin). */
  @AdminOnly()
  @Post("update-data")
  async update() {
    const out = await updateData();
    resetArtifacts();
    resetGvg();
    return out;
  }
}
