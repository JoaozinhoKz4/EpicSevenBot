// Copia para dist/ os arquivos que não são código (snapshots .json usados pelas regras do bot).
import fs from "node:fs";
import path from "node:path";

const SRC = "src";
const DIST = "dist";
let n = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".json")) {
      const out = path.join(DIST, path.relative(SRC, p));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(p, out);
      n++;
    }
  }
}
walk(SRC);
console.log(`${n} arquivos .json copiados para ${DIST}/`);
