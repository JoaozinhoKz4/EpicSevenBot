// Aba "GvG": defesas mais comuns da Guerra de Guildas (relatório do e7bot via E7GW),
// os times que mais as derrubam (com artefatos), suas notas de ataque e o que dá para montar
// com os heróis da conta. O botão Sync baixa os dados de novo do E7GW e do EpicSevenBuilds.
import { useEffect, useMemo, useRef, useState } from "react";
import { revealInPane } from "../../constants";
import MyGvgLog from "./MyGvgLog";
import { Button, HeroIcon, Select, bindStyles } from "../../ui";
import { MINE_KEY, MODE_KEY, codesOf, fmtInt, haveCount, plural, readLs, writeLs } from "./shared";
import { HeroFilter } from "./TeamParts";
import { DefenseRow } from "./DefenseRow";
import { DefenseDetail } from "./DefenseDetail";
import { AttackerDetail } from "./AttackerDetail";
import { SyncBar } from "./SyncBar";
import { useGvgData } from "./useGvgData";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

export default function GvgTab({ gear }: any) {
  const [mode, setMode] = useState<any>(() => readLs(MODE_KEY, "enemy"));
  const [filter, setFilter] = useState<any[]>([]);
  const [sort, setSort] = useState("battles");
  const [sel, setSel] = useState<any>(null);
  const [attSel, setAttSel] = useState<any>(null);
  const [onlyMine, setOnlyMine] = useState<any>(() => readLs(MINE_KEY, false));
  const {
    data,
    notes,
    setNotes,
    sync,
    error,
    startSync,
    lookup: lookupDefense,
    lookingUp,
    lookupErr,
    clearLookupErr,
    pickHeroes,
    heroesByCode,
  } = useGvgData();
  const detailRef = useRef<any>(null);
  const owned = useMemo(() => new Set(gear?.owned || []), [gear]);
  useEffect(() => writeLs(MODE_KEY, mode), [mode]);
  useEffect(() => writeLs(MINE_KEY, onlyMine), [onlyMine]);

  async function lookup(names) {
    const id = await lookupDefense(names);
    if (id) {
      setSel(id);
      setFilter([]);
    }
  }

  const notesByDef = useMemo(() => {
    const m = new Map();
    for (const n of notes) m.set(n.defId, (m.get(n.defId) || 0) + 1);
    return m;
  }, [notes]);

  const enemyList = useMemo(() => {
    if (!data) return { exact: [], near: [] };
    const sols = (d) => d.counters.length + d.community.length + d.reports.length;
    const sorted = [...data.defenses].sort((a, b) => {
      if (sort === "hold") return (b.holdRate ?? -1) - (a.holdRate ?? -1) || (a.rank ?? 999) - (b.rank ?? 999);
      if (sort === "counters") return sols(b) - sols(a) || (a.rank ?? 999) - (b.rank ?? 999);
      if (sort === "notes") return (notesByDef.get(b.id) || 0) - (notesByDef.get(a.id) || 0) || (a.rank ?? 999) - (b.rank ?? 999);
      return (a.rank ?? 999) - (b.rank ?? 999) || (b.teams ?? 0) - (a.teams ?? 0);
    });
    if (!filter.length) return { exact: sorted, near: [] };
    const hits = (d) => codesOf(d.heroes).filter((c) => filter.includes(c)).length;
    const exact = sorted.filter((d) => hits(d) === filter.length);
    const near = filter.length >= 2 ? sorted.filter((d) => hits(d) === filter.length - 1) : [];
    return { exact, near };
  }, [data, filter, sort, notesByDef]);

  const mineList = useMemo(() => {
    if (!data) return { full: [], one: [] };
    const top = data.defenses.filter((d) => d.battles);
    const byHold = (a, b) => b.holdRate - a.holdRate;
    return {
      full: top.filter((d) => haveCount(d.heroes, owned) === 3).sort(byHold),
      one: top.filter((d) => haveCount(d.heroes, owned) === 2).sort(byHold),
    };
  }, [data, owned]);

  const attackers = useMemo(() => {
    if (!data) return [];
    const m = new Map();
    for (const d of data.defenses) {
      for (const c of d.counters) {
        for (const h of c.heroes) {
          if (!h.code) continue;
          const a = m.get(h.code) || { code: h.code, name: h.name, w: 0, l: 0, defIds: new Set() };
          a.w += c.w;
          a.l += c.l;
          a.defIds.add(d.id);
          m.set(h.code, a);
        }
      }
    }
    return [...m.values()].map((a) => ({ ...a, defs: a.defIds.size, rate: a.w / Math.max(1, a.w + a.l) })).sort((a, b) => b.w - a.w);
  }, [data]);

  const selected = data?.defenses.find((d) => d.id === sel) || null;
  const attacker = attackers.find((a) => a.code === attSel) || null;

  function openDefense(id) {
    setSel(id);
    clearLookupErr();
    if (mode === "attackers" || mode === "log") setMode("enemy");
    setTimeout(() => {
      const el = detailRef.current;
      if (!el) return;
      if (el.scrollHeight > el.clientHeight) el.scrollTo({ top: 0, behavior: "smooth" });
      else revealInPane(el, { align: "start" });
    }, 30);
  }

  useEffect(() => {
    if (!data || sel) return;
    setSel(data.defenses[0]?.id || null);
  }, [data, sel]);

  if (error)
    return (
      <main className={cx("gvg")}>
        <section>
          <p className={cx("err")}>{error}</p>
        </section>
      </main>
    );
  if (!data)
    return (
      <main className={cx("gvg")}>
        <section>
          <p className={cx("muted")}>
            <span className={cx("spinner")} /> Carregando dados de GvG...
          </p>
        </section>
      </main>
    );

  const hasGear = owned.size > 0;
  const filterNames = filter.map((c) => heroesByCode.get(c)?.name).filter(Boolean);
  const topCount = data.defenses.filter((d) => d.rank).length;
  return (
    <main className={cx("gvg")}>
      <SyncBar data={data} sync={sync} onSync={startSync} />
      <div className={cx("g-board")}>
        <aside className={cx("g-side")}>
          <div className={cx("g-modes")}>
            <Button
              className={cx(mode === "enemy" ? "on" : "")}
              onClick={() => setMode("enemy")}
              title="Achar os times que derrubam uma defesa"
            >
              ⚔ Atacar
            </Button>
            <Button
              className={cx(mode === "mine" ? "on" : "")}
              onClick={() => setMode("mine")}
              title="Defesas fortes que você consegue montar"
            >
              🛡 Minha defesa
            </Button>
            <Button
              className={cx(mode === "attackers" ? "on" : "")}
              onClick={() => setMode("attackers")}
              title="Heróis que mais vencem no ataque"
            >
              ★ Atacantes
            </Button>
            <Button
              className={cx(mode === "log" ? "on" : "")}
              onClick={() => setMode("log")}
              title="Suas defesas e seus ataques registrados"
            >
              📒 Meu histórico
            </Button>
          </div>

          {mode === "enemy" && (
            <>
              <div className={cx("g-side-top")}>
                <HeroFilter
                  heroes={pickHeroes}
                  value={filter}
                  onChange={setFilter}
                  placeholder="Heróis da torre inimiga (nome em inglês)"
                />
                <div className={cx("row")}>
                  <Select value={sort} onChange={(e) => setSort(e.target.value)} title="Ordem da lista">
                    <option value="battles">Mais enfrentadas</option>
                    <option value="hold">Mais difíceis (segura mais)</option>
                    <option value="counters">Com mais times registrados</option>
                    <option value="notes">Com minhas notas</option>
                  </Select>
                  <span className={cx("muted small")}>
                    {enemyList.exact.length} defesa(s) · top 50 + {data.defenses.length - topCount} outras
                  </span>
                </div>
              </div>
              <div className={cx("g-list pane")}>
                {enemyList.exact.map((d) => (
                  <DefenseRow
                    key={d.id}
                    d={d}
                    owned={owned}
                    selected={d.id === sel}
                    onSelect={openDefense}
                    extra="enemy"
                    noteCount={notesByDef.get(d.id) || 0}
                  />
                ))}
                {filter.length === 3 && !enemyList.exact.length && (
                  <div className={cx("g-lookup")}>
                    <p className={cx("muted small")}>Essa defesa não está na lista.</p>
                    <Button variant="primary" disabled={lookingUp || filterNames.length < 3} onClick={() => lookup(filterNames)}>
                      {lookingUp ? (
                        <>
                          <span className={cx("spinner")} /> Buscando...
                        </>
                      ) : (
                        "Buscar esse trio no E7GW"
                      )}
                    </Button>
                    {lookupErr && <p className={cx("err small")}>{lookupErr}</p>}
                  </div>
                )}
                {filter.length > 0 && filter.length < 3 && !enemyList.exact.length && (
                  <p className={cx("muted small")}>Nenhuma defesa com esses heróis.</p>
                )}
                {enemyList.near.length > 0 && (
                  <>
                    <p className={cx("muted small g-sep")}>Quase iguais (falta 1 herói):</p>
                    {enemyList.near.map((d) => (
                      <DefenseRow
                        key={d.id}
                        d={d}
                        owned={owned}
                        selected={d.id === sel}
                        onSelect={openDefense}
                        extra="enemy"
                        noteCount={notesByDef.get(d.id) || 0}
                      />
                    ))}
                  </>
                )}
              </div>
            </>
          )}

          {mode === "mine" && (
            <div className={cx("g-list pane")}>
              {!hasGear && <p className={cx("warn")}>Importe o gear.txt para ver quais defesas você consegue montar.</p>}
              <p className={cx("muted small g-note")}>
                Defesas do top 50 que você monta com a sua conta, da que mais segurou ataques para a que menos. Mesmo as melhores seguram só
                cerca de 10% dos ataques: o que pesa é quantos times do inimigo conseguem derrubá-las.
              </p>
              <h3>Você tem os 3 heróis ({mineList.full.length})</h3>
              {mineList.full.map((d) => (
                <DefenseRow
                  key={d.id}
                  d={d}
                  owned={owned}
                  selected={d.id === sel}
                  onSelect={openDefense}
                  extra="mine"
                  noteCount={notesByDef.get(d.id) || 0}
                />
              ))}
              {hasGear && !mineList.full.length && <p className={cx("muted small")}>Nenhuma defesa do top 50 completa com a sua conta.</p>}
              {mineList.one.length > 0 && (
                <>
                  <h3>Falta 1 herói ({mineList.one.length})</h3>
                  {mineList.one.map((d) => (
                    <DefenseRow
                      key={d.id}
                      d={d}
                      owned={owned}
                      selected={d.id === sel}
                      onSelect={openDefense}
                      extra="mine"
                      noteCount={notesByDef.get(d.id) || 0}
                    />
                  ))}
                </>
              )}
            </div>
          )}

          {mode === "log" && (
            <div className={cx("g-list pane")}>
              <p className={cx("muted small g-note")}>
                Registre como foram as suas defesas na Guerra de Guildas (quem atacou e se segurou) e veja os ataques que você anotou em
                cada defesa. Tudo fica salvo só na sua conta.
              </p>
            </div>
          )}

          {mode === "attackers" && (
            <div className={cx("g-list pane")}>
              <p className={cx("muted small g-note")}>
                Heróis somados em todos os times de ataque registrados. Bom guia de quem buildar para GvG.
              </p>
              {attackers.map((a, i) => (
                <Button key={a.code} className={cx(`g-row att ${a.code === attSel ? "on" : ""}`)} onClick={() => setAttSel(a.code)}>
                  <span className={cx("g-rank")}>{i + 1}</span>
                  <HeroIcon className={cx("g-att-ico")} code={a.code} size={32} dim={hasGear && !owned.has(a.code)} />
                  <span className={cx("g-att-name")}>{a.name}</span>
                  <span className={cx("g-row-nums")}>
                    <span>{fmtInt(a.w)} vitórias</span>
                    <span>{plural(a.defs, "defesa", "defesas")}</span>
                  </span>
                  {hasGear && owned.has(a.code) && (
                    <span className={cx("g-have full")} title="Na sua conta">
                      ✓
                    </span>
                  )}
                </Button>
              ))}
            </div>
          )}
        </aside>

        <div className={cx("g-main pane")} ref={detailRef}>
          {lookupErr && mode !== "attackers" && <p className={cx("err small")}>{lookupErr}</p>}
          {mode === "log" ? (
            <MyGvgLog pickHeroes={pickHeroes} heroesByCode={heroesByCode} notes={notes} onNotes={setNotes} onSelectDefense={openDefense} />
          ) : mode === "attackers" ? (
            <AttackerDetail attacker={attacker} data={data} owned={owned} onSelect={openDefense} />
          ) : (
            <DefenseDetail
              d={selected}
              data={data}
              owned={owned}
              onlyMine={onlyMine}
              setOnlyMine={setOnlyMine}
              onSelect={openDefense}
              pickHeroes={pickHeroes}
              heroesByCode={heroesByCode}
              notes={notes}
              onNotes={setNotes}
              onLookup={lookup}
              lookingUp={lookingUp}
            />
          )}
          <p className={cx("muted small g-foot")}>
            Fontes:{" "}
            {data.sources.map((s, i) => (
              <span key={s.url}>
                {i > 0 && " · "}
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.name}
                </a>
              </span>
            ))}
            . O e7bot só responde pelo Discord; o E7GW publica o relatório dele. Artefatos: soluções de GvG do E7GW, builds do Samuh e o que
            você escolheu no editor de bônus.
          </p>
        </div>
      </div>
    </main>
  );
}
