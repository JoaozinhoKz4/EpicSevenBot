// Aba "Arena": as defesas de Arena que você enfrenta (4 heróis contra a IA) e os melhores ataques para cada uma.
// O jogo mostra os times vencedores no "Guia de Estratégia" da defesa (abaixo da liga Lenda), mas esses
// números não são públicos fora do cliente. Então a aba junta o que você copia do guia, as suas lutas,
// os dados de GvG para os trios que estão dentro da defesa e a leitura dos kits.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { revealInPane } from "../../constants";
import { ArtifactOptions } from "../gvg/ArtifactOptions";
import { Matchup } from "../gvg/MatchupView";
import { HeroFilter, RateBar, Team } from "../gvg/TeamParts";
import { bestFourth, keyOf, OWN_WEIGHT, rankAttacks } from "./arenaRank";
import { Button, HeroIcon, Input, bindStyles } from "../../ui";
import { arenaApi, catalogApi } from "../../api";
import styles from "../gvg/gvg.module.css";

const cx = bindStyles(styles);

const SEL_KEY = "e7arena-sel";
const pct = (v, d = 1) => (v == null ? "–" : `${(v * 100).toFixed(d).replace(".", ",")}%`);
const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));
const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function Have({ codes, owned }: any) {
  if (!owned.size) return null;
  const n = codes.filter((c) => owned.has(c)).length;
  const full = n === codes.length;
  return <span className={cx(`g-have ${full ? "full" : n === codes.length - 1 ? "two" : ""}`)} title="Heróis desse time que estão na sua conta">{n}/{codes.length}</span>;
}

function KitTag({ kit }: any) {
  if (!kit) return null;
  return (
    <span className={cx("g-tag mu")} title={`Pelo kit: ${kit.counters} counter(s) do seu time, ${kit.threats} ameaça(s) da defesa`}>
      <span className={cx("good")}>✔{kit.counters}</span> <span className={cx("bad")}>⚠{kit.threats}</span>
    </span>
  );
}

/** Formulário de registro: copiar do Guia de Estratégia do jogo ou anotar uma luta sua. */
function RecordForm({ def, pickHeroes, preset, onSaved }: any) {
  const [kind, setKind] = useState("guia");
  const [heroes, setHeroes] = useState([]);
  const [rate, setRate] = useState("");
  const [battles, setBattles] = useState("");
  const [result, setResult] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef(null);

  useEffect(() => {
    if (!preset) return;
    setHeroes(preset.codes);
    setKind(preset.kind || "luta");
    setTimeout(() => box.current && revealInPane(box.current, { align: "center" }), 30);
  }, [preset]);
  useEffect(() => { setHeroes([]); setRate(""); setBattles(""); setResult(null); setText(""); setErr(""); }, [def.id]);

  const ready = heroes.length >= 1 && (kind === "guia" ? rate !== "" : Boolean(result));
  async function save() {
    setBusy(true);
    setErr("");
    try {
      const r = await arenaApi.saveRecord({ defId: def.id, attack: heroes, kind, rate, battles, result, text });
      onSaved(r);
      setHeroes([]); setRate(""); setBattles(""); setResult(null); setText("");
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={cx("g-noteform a-form")} ref={box}>
      <div className={cx("g-modes a-kind")}>
        <Button className={cx(kind === "guia" ? "on" : "")} onClick={() => setKind("guia")} title="Copiar um time do Guia de Estratégia que o jogo mostra nessa defesa">📋 Do Guia do jogo</Button>
        <Button className={cx(kind === "luta" ? "on" : "")} onClick={() => setKind("luta")} title="Anotar uma luta sua">⚔ Minha luta</Button>
      </div>
      <HeroFilter heroes={pickHeroes} value={heroes} onChange={setHeroes} max={4} placeholder="Heróis do ataque (nome em inglês, até 4)" />
      {kind === "guia" ? (
        <div className={cx("row")}>
          <label className={cx("small")}>Vitória <Input className={cx("a-num")} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="87,5" /> %</label>
          <label className={cx("small")}>Lutas <Input className={cx("a-num")} inputMode="numeric" value={battles} onChange={(e) => setBattles(e.target.value.replace(/\D/g, ""))} placeholder="1234" /></label>
          <span className={cx("muted small")}>Se já tiver esse time, o número novo substitui o antigo.</span>
        </div>
      ) : (
        <div className={cx("row")}>
          <Button className={cx(`g-resbtn ${result === "win" ? "on win" : ""}`)} onClick={() => setResult(result === "win" ? null : "win")}>✓ Venci</Button>
          <Button className={cx(`g-resbtn ${result === "loss" ? "on loss" : ""}`)} onClick={() => setResult(result === "loss" ? null : "loss")}>✗ Perdi</Button>
        </div>
      )}
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Opcional: ordem das skills, velocidades, quem cortar primeiro..." />
      <div className={cx("row")}>
        <span className={cx("grow")} />
        <Button variant="primary" disabled={busy || !ready} onClick={save}>{busy ? "Salvando..." : "Salvar"}</Button>
      </div>
      {err && <p className={cx("err small")}>{err}</p>}
    </div>
  );
}

function AttackRow({ a, i, def, owned, arts, kits, open, onToggle, onQuick, onDelete }: any) {
  const g = a.guide;
  return (
    <div className={cx(`g-counter-wrap ${open ? "open" : ""}`)}>
      <Button className={cx(`g-counter a-attack ${owned.size && a.codes.every((c) => owned.has(c)) ? "can" : ""}`)} onClick={onToggle}>
        <span className={cx("g-rank a-rank")}>{i + 1}</span>
        <Team team={a.team} owned={owned} size={36} names arts={arts} />
        <span className={cx("a-src")}>
          {g ? (
            <span className={cx("a-guide")} title={`Guia de Estratégia do jogo, anotado em ${fmtWhen(g.at)}`}>
              <RateBar rate={g.rate} battles={g.battles ?? 0} />
              <span className={cx("muted small")}>{g.battles ? `${fmtInt(g.battles)} lutas` : "lutas ?"} · jogo</span>
            </span>
          ) : (
            <span className={cx("muted small")}>sem dado do jogo</span>
          )}
          {a.wins + a.losses > 0 && <span className={cx("a-mine small")} title="Suas lutas">você: <b className={cx("good")}>{a.wins}V</b> <b className={cx("bad")}>{a.losses}D</b></span>}
        </span>
        <span className={cx("g-counter-side")}>
          <Have codes={a.codes} owned={owned} />
          <KitTag kit={a.kit} />
          <span className={cx("a-score")} title="Nota do ranking: chance de vitória com margem de segurança (mais lutas = mais confiança), ajustada pelo kit">{Math.round(a.score)}</span>
          <span className={cx("g-caret")}>{open ? "▴" : "▾"}</span>
        </span>
      </Button>
      {open && (
        <div className={cx("g-counter-more")}>
          <div className={cx("row")}>
            <span className={cx("muted small grow")}>Lutou com esse time agora?</span>
            <Button className={cx("g-resbtn")} onClick={() => onQuick(a.codes, "win")}>✓ Venci</Button>
            <Button className={cx("g-resbtn")} onClick={() => onQuick(a.codes, "loss")}>✗ Perdi</Button>
          </div>
          <h4>Quem countera quem</h4>
          <Matchup attack={a.team} defense={def.team} kits={kits} />
          <h4>Artefatos</h4>
          <ArtifactOptions team={a.team} arts={arts} />
          <h4>Registros</h4>
          <div className={cx("g-tips")}>
            {a.records.map((r) => (
              <div key={r.id} className={cx(`g-tip g-note-card ${r.result || ""}`)}>
                <div className={cx("row")}>
                  {r.kind === "guia" ? (
                    <span className={cx("g-tag com")}>📋 Guia do jogo: {pct(r.rate)}{r.battles ? ` · ${fmtInt(r.battles)} lutas` : ""}</span>
                  ) : r.result === "win" ? <span className={cx("g-res win")}>✓ Venci</span> : <span className={cx("g-res loss")}>✗ Perdi</span>}
                  <span className={cx("grow")} />
                  <span className={cx("muted small")}>{fmtWhen(r.at)}</span>
                  <Button className={cx("g-x")} onClick={() => onDelete(r.id)} title="Apagar registro">×</Button>
                </div>
                {r.text && <p>{r.text}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Trio de GvG que está dentro da defesa: times que o derrubam e o 4º herói sugerido pelo kit. */
function GvgIdea({ idea, def, owned, kits, hero, pool, onUse }: any) {
  const [open, setOpen] = useState(null);
  const fourth = useMemo(() => {
    if (!open) return null;
    const c = idea.counters.find((x) => x.key === open);
    return c ? bestFourth(c.heroes.map((h) => h.code), def.heroes, pool, kits, hero) : null;
  }, [open, idea, def.heroes, pool, kits, hero]);
  return (
    <div className={cx("g-tip a-idea")}>
      <div className={cx("row")}>
        <span className={cx("small")}>Trio da GvG:</span>
        <Team team={idea.trio.map(hero)} size={28} />
        {idea.left.length > 0 && (
          <span className={cx("small muted a-left")}>sobra {idea.left.map((c) => <HeroIcon key={c} code={c} size={22} title={hero(c).name} />)} {idea.left.map((c) => hero(c).name).join(", ")}</span>
        )}
        <span className={cx("grow")} />
        {idea.rank ? <span className={cx("chip small")}>GvG #{idea.rank} · segura {pct(idea.holdRate)}</span> : <span className={cx("chip small")}>fora do top 50</span>}
      </div>
      {idea.counters.length ? (
        <div className={cx("g-counters a-ideas")}>
          {idea.counters.map((c) => {
            const isOpen = open === c.key;
            return (
              <div key={c.key} className={cx(`g-counter-wrap ${isOpen ? "open" : ""}`)}>
                <Button className={cx("g-counter")} onClick={() => setOpen(isOpen ? null : c.key)} title="Sugerir o 4º herói para a Arena">
                  <Team team={c.heroes} owned={owned} size={30} />
                  <span className={cx("g-wl")}>{fmtInt(c.w)}–{fmtInt(c.l)}</span>
                  <RateBar rate={c.rate} battles={c.battles} />
                  <span className={cx("g-counter-side")}><span className={cx("g-link small")}>+ 4º herói {isOpen ? "▴" : "▾"}</span></span>
                </Button>
                {isOpen && (
                  <div className={cx("g-counter-more")}>
                    <p className={cx("muted small g-note")}>
                      4º herói que mais ajuda contra os 4 da defesa, pela leitura dos kits{owned.size ? " (só heróis da sua conta)" : ""}:
                    </p>
                    {fourth?.length ? (
                      <div className={cx("a-fourth")}>
                        {fourth.map((f) => (
                          <Button key={f.code} className={cx("a-fourth-item")} onClick={() => onUse([...c.heroes.map((h) => h.code), f.code])} title="Usar esse time no registro">
                            <HeroIcon code={f.code} size={30} />
                            <span className={cx("grow")}>{hero(f.code).name}</span>
                            <KitTag kit={f} />
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <p className={cx("muted small")}>Sem kit suficiente para sugerir. Rode o Sync da aba GvG.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className={cx("muted small")}>O E7GW não tem placar para esse trio.</p>
      )}
    </div>
  );
}

function DefenseDetail({ def, data, owned, pickHeroes, hero, onPayload, onDelete }: any) {
  const [open, setOpen] = useState(null);
  const [preset, setPreset] = useState(null);
  const [onlyMine, setOnlyMine] = useState(false);
  useEffect(() => { setOpen(null); setPreset(null); }, [def.id]);
  const kits = data.kits;
  const arts = data.artifacts || {};
  const ranked = useMemo(() => rankAttacks(def, data.records, kits, hero), [def, data.records, kits, hero]);
  const pool = useMemo(() => (owned.size ? [...owned] : Object.keys(kits || {})), [owned, kits]);
  const full = { ...def, team: def.heroes.map(hero) };
  const list = onlyMine && owned.size ? ranked.filter((a) => a.codes.every((c) => owned.has(c))) : ranked;

  async function quick(codes, result) {
    try {
      onPayload(await arenaApi.saveRecord({ defId: def.id, attack: codes, kind: "luta", result }));
    } catch { /* o formulário mostra os erros */ }
  }
  async function del(id) {
    onPayload(await arenaApi.removeRecord(id));
  }
  return (
    <div className={cx("g-detail")}>
      <div className={cx("g-detail-head")}>
        <Team team={full.team} owned={owned} size={60} names />
        <div className={cx("g-detail-stats")}>
          <span className={cx("chip")}>Ataques registrados: <b>{ranked.length}</b></span>
          {owned.size > 0 && <span className={cx("chip")}>Você tem: <b>{def.heroes.filter((c) => owned.has(c)).length}/{def.heroes.length}</b></span>}
          <span className={cx("grow")} />
          <Button className={cx("g-link")} onClick={() => onDelete(def.id)} title="Apaga a defesa e os registros dela">🗑 Apagar defesa</Button>
        </div>
      </div>

      <section className={cx("g-block")}>
        <div className={cx("row")}>
          <h3 className={cx("grow")}>Melhores ataques</h3>
          {owned.size > 0 && ranked.length > 0 && (
            <label className={cx("small")}><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Só os que eu consigo montar</label>
          )}
        </div>
        <p className={cx("muted small g-note")}>
          Ordenados pela chance de vitória com margem de segurança: muitas lutas valem mais que poucas. Os números do Guia do jogo entram como estão;
          cada luta sua vale {OWN_WEIGHT} lutas do guia. A leitura dos kits (✔ counters, ⚠ ameaças) só desempata.
        </p>
        {list.length ? (
          <div className={cx("g-counters")}>
            {list.map((a, i) => (
              <AttackRow key={a.key} a={a} i={i} def={full} owned={owned} arts={arts} kits={kits} open={open === a.key} onToggle={() => setOpen(open === a.key ? null : a.key)} onQuick={quick} onDelete={del} />
            ))}
          </div>
        ) : (
          <p className={cx("muted small")}>{ranked.length ? "Nenhum desses times dá para montar com a sua conta." : "Nenhum ataque registrado ainda. Copie os times do Guia de Estratégia do jogo no formulário abaixo."}</p>
        )}
      </section>

      <section className={cx("g-block")}>
        <h3>Registrar ataque</h3>
        <p className={cx("muted small g-note")}>
          No jogo, abra essa defesa na Arena e toque em <b>Guia de Estratégia</b> (aparece abaixo da liga Lenda). Copie aqui cada time com a % de vitória e o nº de lutas.
          Depois de lutar, marque se venceu.
        </p>
        <RecordForm def={def} pickHeroes={pickHeroes} preset={preset} onSaved={onPayload} />
      </section>

      <section className={cx("g-block")}>
        <h3>Ideias da GvG</h3>
        <p className={cx("muted small g-note")}>
          A GvG também é contra a IA. Para cada trio dessa defesa que aparece no relatório do e7bot (E7GW), os times que mais o derrubam.
          Clique num time para ver o 4º herói que melhor cobre o herói que sobra, e “usar” para anotar a luta.
        </p>
        {def.gvg?.length ? (
          <div className={cx("g-tips")}>
            {def.gvg.map((idea) => (
              <GvgIdea key={idea.defId} idea={idea} def={def} owned={owned} kits={kits} hero={hero} pool={pool} onUse={(codes) => setPreset({ codes, kind: "luta", t: Date.now() })} />
            ))}
          </div>
        ) : (
          <p className={cx("muted small")}>Nenhum trio dessa defesa está nos dados de GvG. Rode o Sync na aba GvG ou busque o trio por lá.</p>
        )}
      </section>
    </div>
  );
}

export default function ArenaTab({ gear }: any) {
  const [data, setData] = useState(null);
  const [allHeroes, setAllHeroes] = useState([]);
  const [error, setError] = useState("");
  const [sel, setSel] = useState(() => {
    try { return localStorage.getItem(SEL_KEY); } catch { return null; }
  });
  const [newDef, setNewDef] = useState([]);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");
  const detailRef = useRef(null);
  const owned = useMemo(() => new Set(gear?.owned || []), [gear]);

  const reload = useCallback(() => arenaApi.get().then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => {
    reload();
    catalogApi.heroes().then(setAllHeroes).catch(() => {});
  }, [reload]);
  useEffect(() => {
    try { if (sel) localStorage.setItem(SEL_KEY, sel); } catch { /* armazenamento indisponível */ }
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
    } catch (e) {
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

  if (error) return <main className={cx("gvg arena")}><section><p className={cx("err")}>{error}</p></section></main>;
  if (!data) return <main className={cx("gvg arena")}><section><p className={cx("muted")}><span className={cx("spinner")} /> Carregando Arena...</p></section></main>;

  const selected = data.defenses.find((d) => d.id === sel) || data.defenses[0] || null;
  const existing = newDef.length >= 2 ? data.defenses.find((d) => d.id === keyOf(newDef)) : null;
  return (
    <main className={cx("gvg arena")}>
      <div className={cx("g-syncbar")}>
        <span className={cx("g-sync-info small")}>
          Os times vencedores de cada defesa vêm do <b>Guia de Estratégia</b> do jogo (servidor da Smilegate, sem acesso público): copie-os aqui.
          Ideias extras saem dos dados de GvG{data.gvgReport?.report ? ` (relatório de ${new Date(`${data.gvgReport.report.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")})` : ""} e dos kits.
        </span>
      </div>
      <div className={cx("g-board")}>
        <aside className={cx("g-side")}>
          <div className={cx("g-side-top")}>
            <HeroFilter heroes={pickHeroes} value={newDef} onChange={setNewDef} max={4} placeholder="Heróis da defesa inimiga (nome em inglês, 4)" />
            <div className={cx("row")}>
              <Button variant="primary" disabled={busy || newDef.length < 2} onClick={() => (existing ? (open(existing.id), setNewDef([])) : create())}>
                {existing ? "Abrir essa defesa" : busy ? "Salvando..." : "+ Adicionar defesa"}
              </Button>
              <span className={cx("muted small")}>{plural(data.defenses.length, "defesa salva", "defesas salvas")}</span>
            </div>
            {formErr && <p className={cx("err small")}>{formErr}</p>}
          </div>
          <div className={cx("g-list pane")}>
            {!data.defenses.length && (
              <p className={cx("muted small g-note")}>
                Adicione as defesas que aparecem para você na Arena. Para cada uma, copie do Guia de Estratégia do jogo os times que vencem, e anote as suas lutas.
              </p>
            )}
            {data.defenses.map((d) => {
              const s = summary.get(d.id);
              return (
                <Button key={d.id} className={cx(`g-row ${selected?.id === d.id ? "on" : ""}`)} onClick={() => open(d.id)}>
                  <span className={cx("g-rank")}>{d.gvg?.length ? "GvG" : "–"}</span>
                  <Team team={d.heroes.map(hero)} size={30} />
                  <span className={cx("g-row-nums")}>
                    {s?.best != null ? <span title="Melhor % de vitória anotada do Guia do jogo">melhor {pct(s.best)}</span> : <span className={cx("muted")}>sem dado do jogo</span>}
                  </span>
                  <span className={cx("g-row-tags")}>
                    {s?.guide.size > 0 && <span className={cx("g-tag com")} title="Times copiados do Guia de Estratégia">📋 {s.guide.size}</span>}
                    {s?.fights > 0 && <span className={cx("g-tag note")} title="Suas lutas">⚔ {s.fights}</span>}
                    {d.gvg?.length > 0 && <span className={cx("g-tag")} title="Trios dessa defesa com dados de GvG">{plural(d.gvg.length, "trio", "trios")} na GvG</span>}
                  </span>
                </Button>
              );
            })}
          </div>
        </aside>
        <div className={cx("g-main pane")} ref={detailRef}>
          {selected ? (
            <DefenseDetail def={selected} data={data} owned={owned} pickHeroes={pickHeroes} hero={hero} onPayload={setData} onDelete={remove} />
          ) : (
            <div className={cx("g-empty muted")}>Adicione uma defesa à esquerda para começar.</div>
          )}
          <p className={cx("muted small g-foot")}>
            Fonte dos números do jogo: “Guia de Estratégia” da Arena (atualização de 19/02/2026), copiado por você.
            Ideias da GvG: <a href="https://e7gw.xyz/defenses" target="_blank" rel="noreferrer">E7GW</a> (relatório do e7bot). Kits: EpicSevenBuilds.
          </p>
        </div>
      </div>
    </main>
  );
}
