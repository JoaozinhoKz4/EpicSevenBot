// Aba "Arena": as defesas de Arena que você enfrenta (4 heróis contra a IA) e os melhores ataques para cada uma.
// O jogo mostra os times vencedores no "Guia de Estratégia" da defesa (abaixo da liga Lenda), mas esses
// números não são públicos fora do cliente. Então a aba junta o que você copia do guia, as suas lutas,
// os dados de GvG para os trios que estão dentro da defesa e a leitura dos kits.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HeroFilter, Team } from "../gvg/TeamParts";
import { keyOf } from "./arenaRank";
import { Button } from "../../ui";
import { arenaApi, catalogApi } from "../../api";
import { SEL_KEY, cx, pct, plural } from "./shared";
import { DefenseDetail } from "./ArenaDefense";

export default function ArenaTab({ gear }: any) {
  const [data, setData] = useState<any>(null);
  const [allHeroes, setAllHeroes] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [sel, setSel] = useState(() => {
    try {
      return localStorage.getItem(SEL_KEY);
    } catch {
      return null;
    }
  });
  const [newDef, setNewDef] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");
  const detailRef = useRef<any>(null);
  const owned = useMemo(() => new Set(gear?.owned || []), [gear]);

  const reload = useCallback(
    () =>
      arenaApi
        .get()
        .then(setData)
        .catch((e: any) => setError(e.message)),
    [],
  );
  useEffect(() => {
    reload();
    catalogApi
      .heroes()
      .then(setAllHeroes)
      .catch(() => {});
  }, [reload]);
  useEffect(() => {
    try {
      if (sel) localStorage.setItem(SEL_KEY, sel);
    } catch {
      /* armazenamento indisponível */
    }
  }, [sel]);

  const heroesByCode = useMemo(() => new Map(allHeroes.map((h) => [h.code, { code: h.code, name: h.name }])), [allHeroes]);
  const hero = useCallback((c) => heroesByCode.get(c) || { code: c, name: c }, [heroesByCode]);
  const pickHeroes = useMemo(() => allHeroes.map((h) => ({ code: h.code, name: h.name })), [allHeroes]);

  const summary = useMemo(() => {
    const m = new Map();
    for (const r of data?.records || []) {
      const s = m.get(r.defId) || { guide: new Set(), fights: 0, best: null };
      if (r.kind === "guia") {
        s.guide.add(r.key);
        if (s.best == null || r.rate > s.best) s.best = r.rate;
      } else s.fights++;
      m.set(r.defId, s);
    }
    return m;
  }, [data]);

  function open(id) {
    setSel(id);
    setTimeout(() => {
      const el = detailRef.current;
      if (el && el.scrollHeight > el.clientHeight) el.scrollTo({ top: 0, behavior: "smooth" });
    }, 30);
  }
  async function create() {
    setBusy(true);
    setFormErr("");
    try {
      const r = await arenaApi.saveDefense(newDef);
      setData(r);
      setNewDef([]);
      open(r.id);
    } catch (e: any) {
      setFormErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    const def = data.defenses.find((d) => d.id === id);
    const n = data.records.filter((r) => r.defId === id).length;
    if (n && !window.confirm(`Apagar essa defesa e ${plural(n, "registro", "registros")}?`)) return;
    const r = await arenaApi.removeDefense(id);
    setData(r);
    if (sel === id || !def) setSel(r.defenses[0]?.id || null);
  }

  if (error)
    return (
      <main className={cx("gvg arena")}>
        <section>
          <p className={cx("err")}>{error}</p>
        </section>
      </main>
    );
  if (!data)
    return (
      <main className={cx("gvg arena")}>
        <section>
          <p className={cx("muted")}>
            <span className={cx("spinner")} /> Carregando Arena...
          </p>
        </section>
      </main>
    );

  const selected = data.defenses.find((d) => d.id === sel) || data.defenses[0] || null;
  const existing = newDef.length >= 2 ? data.defenses.find((d) => d.id === keyOf(newDef)) : null;
  return (
    <main className={cx("gvg arena")}>
      <div className={cx("g-syncbar")}>
        <span className={cx("g-sync-info small")}>
          Os times vencedores de cada defesa vêm do <b>Guia de Estratégia</b> do jogo (servidor da Smilegate, sem acesso público): copie-os
          aqui. Ideias extras saem dos dados de GvG
          {data.gvgReport?.report
            ? ` (relatório de ${new Date(`${data.gvgReport.report.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")})`
            : ""}{" "}
          e dos kits.
        </span>
      </div>
      <div className={cx("g-board")}>
        <aside className={cx("g-side")}>
          <div className={cx("g-side-top")}>
            <HeroFilter
              heroes={pickHeroes}
              value={newDef}
              onChange={setNewDef}
              max={4}
              placeholder="Heróis da defesa inimiga (nome em inglês, 4)"
            />
            <div className={cx("row")}>
              <Button
                variant="primary"
                disabled={busy || newDef.length < 2}
                onClick={() => (existing ? (open(existing.id), setNewDef([])) : create())}
              >
                {existing ? "Abrir essa defesa" : busy ? "Salvando..." : "+ Adicionar defesa"}
              </Button>
              <span className={cx("muted small")}>{plural(data.defenses.length, "defesa salva", "defesas salvas")}</span>
            </div>
            {formErr && <p className={cx("err small")}>{formErr}</p>}
          </div>
          <div className={cx("g-list pane")}>
            {!data.defenses.length && (
              <p className={cx("muted small g-note")}>
                Adicione as defesas que aparecem para você na Arena. Para cada uma, copie do Guia de Estratégia do jogo os times que vencem,
                e anote as suas lutas.
              </p>
            )}
            {data.defenses.map((d) => {
              const s = summary.get(d.id);
              return (
                <Button key={d.id} className={cx(`g-row ${selected?.id === d.id ? "on" : ""}`)} onClick={() => open(d.id)}>
                  <span className={cx("g-rank")}>{d.gvg?.length ? "GvG" : "–"}</span>
                  <Team team={d.heroes.map(hero)} size={30} />
                  <span className={cx("g-row-nums")}>
                    {s?.best != null ? (
                      <span title="Melhor % de vitória anotada do Guia do jogo">melhor {pct(s.best)}</span>
                    ) : (
                      <span className={cx("muted")}>sem dado do jogo</span>
                    )}
                  </span>
                  <span className={cx("g-row-tags")}>
                    {s?.guide.size > 0 && (
                      <span className={cx("g-tag com")} title="Times copiados do Guia de Estratégia">
                        📋 {s.guide.size}
                      </span>
                    )}
                    {s?.fights > 0 && (
                      <span className={cx("g-tag note")} title="Suas lutas">
                        ⚔ {s.fights}
                      </span>
                    )}
                    {d.gvg?.length > 0 && (
                      <span className={cx("g-tag")} title="Trios dessa defesa com dados de GvG">
                        {plural(d.gvg.length, "trio", "trios")} na GvG
                      </span>
                    )}
                  </span>
                </Button>
              );
            })}
          </div>
        </aside>
        <div className={cx("g-main pane")} ref={detailRef}>
          {selected ? (
            <DefenseDetail
              def={selected}
              data={data}
              owned={owned}
              pickHeroes={pickHeroes}
              hero={hero}
              onPayload={setData}
              onDelete={remove}
            />
          ) : (
            <div className={cx("g-empty muted")}>Adicione uma defesa à esquerda para começar.</div>
          )}
          <p className={cx("muted small g-foot")}>
            Fonte dos números do jogo: “Guia de Estratégia” da Arena (atualização de 19/02/2026), copiado por você. Ideias da GvG:{" "}
            <a href="https://e7gw.xyz/defenses" target="_blank" rel="noreferrer">
              E7GW
            </a>{" "}
            (relatório do e7bot). Kits: EpicSevenBuilds.
          </p>
        </div>
      </div>
    </main>
  );
}
