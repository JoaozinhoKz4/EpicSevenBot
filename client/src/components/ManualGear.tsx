// Gear manual: cadastra no site o equipamento de um herói que o gear.txt do Fribbels ainda não traz
// (ex.: herói lançado hoje). Cada slot pode usar uma peça do seu inventário (do gear.txt) ou uma peça
// digitada. Fica salvo no servidor e vale em todas as abas, junto com o gear.txt.
// Qualquer parte do app abre com openManualGear(código?).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SET_PT, SLOT_PT, STAT_PT, fmt } from "../constants";
import { ICON } from "./draft/draftLogic";
import { catalogApi, manualGearApi } from "../api";
import styles from "./ManualGear.module.css";
import { Button, Input, Modal, Select, bindStyles } from "../ui";

const cx = bindStyles(styles);

const OPEN_EVENT = "e7-open-manual-gear";
export const openManualGear = (code = null) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: code }));

const SLOTS = ["weapon", "helmet", "armor", "necklace", "ring", "boots"];
const SETS = Object.keys(SET_PT);
// Valor do principal de uma peça épica nível 85 +15 (dá para corrigir).
const MAIN_DEFAULT = { atk: 500, hp: 2700, def: 300, atk_pct: 65, hp_pct: 65, def_pct: 65, spd: 45, chc: 60, chd: 70, eff: 65, efr: 65 };
const FIXED_MAIN = { weapon: "atk", helmet: "hp", armor: "def" };
const PCT = new Set(["atk_pct", "hp_pct", "def_pct", "chc", "chd", "eff", "efr"]);
const statTxt = (k, v) => `${STAT_PT[k] || k} ${PCT.has(k) ? `${Math.round(v * 10) / 10}%` : fmt(k, v)}`;

const emptyPiece = (slot) => ({
  mode: "manual",
  set: "speed",
  enhance: 15,
  main: { type: FIXED_MAIN[slot] || "", value: FIXED_MAIN[slot] ? MAIN_DEFAULT[FIXED_MAIN[slot]] : "" },
  subs: [
    ["", ""],
    ["", ""],
    ["", ""],
    ["", ""],
  ],
});

/** Peça já salva/resolvida -> estado do editor. */
function toDraft(slot, saved, equipped) {
  if (!saved) return null;
  if (saved.ref) return { mode: "ref", ref: saved.ref, item: equipped || null };
  const subs = Object.entries(saved.subs || {}).map(([k, v]) => [k, String(v)]);
  while (subs.length < 4) subs.push(["", ""]);
  return { mode: "manual", set: saved.set, enhance: saved.enhance, main: { type: saved.main.type, value: String(saved.main.value) }, subs };
}
function toBody(d) {
  if (!d) return null;
  if (d.mode === "ref") return { ref: d.ref };
  return {
    set: d.set,
    enhance: d.enhance,
    main: d.main,
    subs: Object.fromEntries(d.subs.filter(([k, v]) => k && v !== "").map(([k, v]) => [k, v])),
  };
}

function PieceLine({ it }: any) {
  if (!it) return null;
  return (
    <span className={cx("mg-line small")}>
      <img
        src={`/icons/sets/${it.set}.png`}
        alt=""
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
      <b>{SET_PT[it.set] || it.set}</b> +{it.enhance} · {statTxt(it.main.type, it.main.value)}
      <span className={cx("muted")}>
        {" "}
        ·{" "}
        {Object.entries(it.subs || {})
          .map(([k, v]) => statTxt(k, v))
          .join(" · ")}
      </span>
    </span>
  );
}

/** Escolhe uma peça do inventário (gear.txt) para o slot. */
function InventoryPicker({ slot, rules, onPick, current }: any) {
  const [set, setSet] = useState("");
  const [main, setMain] = useState("");
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    manualGearApi
      .inventory(slot, { set, main })
      .then(setData)
      .catch(() => setData({ total: 0, items: [] }));
  }, [slot, set, main]);
  return (
    <div className={cx("mg-inv")}>
      <div className={cx("row")}>
        <Select value={set} onChange={(e) => setSet(e.target.value)}>
          <option value="">Todos os conjuntos</option>
          {SETS.map((s) => (
            <option key={s} value={s}>
              {SET_PT[s]}
            </option>
          ))}
        </Select>
        {rules.mains[slot].length > 1 && (
          <Select value={main} onChange={(e) => setMain(e.target.value)}>
            <option value="">Qualquer principal</option>
            {rules.mains[slot].map((k) => (
              <option key={k} value={k}>
                {STAT_PT[k]}
              </option>
            ))}
          </Select>
        )}
        <span className={cx("muted small")}>
          {data ? `${data.total} peça(s)${data.total > data.items.length ? `, mostrando ${data.items.length}` : ""}` : "Carregando..."}
        </span>
      </div>
      <div className={cx("mg-inv-list")}>
        {data?.items.map((it) => (
          <Button key={it.id} className={cx(`mg-inv-item ${current === it.id ? "on" : ""}`)} onClick={() => onPick(it)}>
            <PieceLine it={it} />
            {it.equippedBy && <span className={cx("muted small mg-who")}>em {it.equippedBy}</span>}
          </Button>
        ))}
        {data && !data.items.length && <p className={cx("muted small")}>Nenhuma peça desse tipo no gear.txt.</p>}
      </div>
    </div>
  );
}

/** Formulário de peça digitada. */
function ManualPiece({ slot, d, rules, onChange }: any) {
  const set = (patch) => onChange({ ...d, ...patch });
  const setSub = (i, k, v) => {
    const subs = d.subs.map((s, j) => (j === i ? [k, v] : s));
    onChange({ ...d, subs });
  };
  const used = new Set([d.main.type, ...d.subs.map(([k]) => k)]);
  return (
    <div className={cx("mg-form")}>
      <label>
        Conjunto
        <Select value={d.set} onChange={(e) => set({ set: e.target.value })}>
          {SETS.map((s) => (
            <option key={s} value={s}>
              {SET_PT[s]}
            </option>
          ))}
        </Select>
      </label>
      <label>
        Nível +
        <Input type="number" min="0" max="15" value={d.enhance} onChange={(e) => set({ enhance: e.target.value })} />
      </label>
      <label>
        Principal
        <span className={cx("mg-pair")}>
          <Select
            value={d.main.type}
            disabled={rules.mains[slot].length === 1}
            onChange={(e) => set({ main: { type: e.target.value, value: MAIN_DEFAULT[e.target.value] ?? "" } })}
          >
            {!d.main.type && <option value="">escolha</option>}
            {rules.mains[slot].map((k) => (
              <option key={k} value={k}>
                {STAT_PT[k]}
              </option>
            ))}
          </Select>
          <Input type="number" min="0" value={d.main.value} onChange={(e) => set({ main: { ...d.main, value: e.target.value } })} />
        </span>
      </label>
      {d.subs.map(([k, v], i) => (
        <label key={i}>
          Substatus {i + 1}
          <span className={cx("mg-pair")}>
            <Select value={k} onChange={(e) => setSub(i, e.target.value, v)}>
              <option value="">—</option>
              {rules.subs
                .filter(
                  (s) =>
                    s === k || (!used.has(s) && !(slot === "weapon" && s.startsWith("def")) && !(slot === "armor" && s.startsWith("atk"))),
                )
                .map((s) => (
                  <option key={s} value={s}>
                    {STAT_PT[s]}
                  </option>
                ))}
            </Select>
            <Input type="number" min="0" step="0.1" value={v} disabled={!k} onChange={(e) => setSub(i, k, e.target.value)} />
          </span>
        </label>
      ))}
    </div>
  );
}

function SlotCard({ slot, d, rules, hasFile, onChange }: any) {
  const mode = d?.mode || "none";
  return (
    <div className={cx(`mg-slot ${mode}`)}>
      <div className={cx("mg-slot-head")}>
        <img
          src={`/icons/gear/${slot}.png`}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
        <b>{SLOT_PT[slot]}</b>
        <span className={cx("grow")} />
        <span className={cx("mg-modes")}>
          <Button className={cx(mode === "none" ? "on" : "")} onClick={() => onChange(null)} title="Sem peça nesse slot">
            Vazio
          </Button>
          <Button
            className={cx(mode === "ref" ? "on" : "")}
            disabled={!hasFile}
            onClick={() => onChange({ mode: "ref", ref: null, item: null })}
            title={hasFile ? "Escolher uma peça do seu gear.txt" : "Importe um gear.txt para escolher peças do inventário"}
          >
            Do inventário
          </Button>
          <Button className={cx(mode === "manual" ? "on" : "")} onClick={() => onChange(d?.mode === "manual" ? d : emptyPiece(slot))}>
            Digitar
          </Button>
        </span>
      </div>
      {mode === "ref" && (
        <>
          {d.item ? (
            <div className={cx("mg-chosen")}>
              <PieceLine it={d.item} />
            </div>
          ) : (
            <p className={cx("muted small")}>Escolha a peça abaixo.</p>
          )}
          <InventoryPicker slot={slot} rules={rules} current={d.ref} onPick={(it) => onChange({ mode: "ref", ref: it.id, item: it })} />
        </>
      )}
      {mode === "manual" && <ManualPiece slot={slot} d={d} rules={rules} onChange={onChange} />}
    </div>
  );
}

export function ManualGearModal({ onSaved }: any) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<any>(null); // /api/manual-gear
  const [heroes, setHeroes] = useState<any[]>([]);
  const [code, setCode] = useState<any>(null);
  const [owned, setOwned] = useState(true);
  const [pieces, setPieces] = useState<Record<string, any>>({});
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState<any>(null); // null | {mode: "export"|"import", text}
  const imported = useRef<any>(null); // peças vindas de um código, aplicadas ao abrir o herói

  const reload = useCallback(
    () =>
      manualGearApi
        .list()
        .then(setList)
        .catch((e: any) => setMsg({ err: e.message })),
    [],
  );

  useEffect(() => {
    const fn = (e) => {
      setOpen(true);
      setMsg(null);
      reload();
      catalogApi
        .heroes()
        .then(setHeroes)
        .catch(() => {});
      if (e.detail) setCode(e.detail);
    };
    window.addEventListener(OPEN_EVENT, fn);
    return () => window.removeEventListener(OPEN_EVENT, fn);
  }, [reload]);

  // Carrega o herói escolhido.
  useEffect(() => {
    if (!open || !code) return;
    manualGearApi
      .get(code)
      .then((r) => {
        setOwned(r.saved ? r.saved.owned !== false : true);
        const imp = imported.current?.code === code ? imported.current.pieces : null;
        imported.current = null;
        setPieces(
          Object.fromEntries(
            SLOTS.map((s) => [
              s,
              imp
                ? imp[s]
                  ? toDraft(s, imp[s].ref ? { ref: imp[s].ref } : imp[s], imp[s].item)
                  : null
                : toDraft(s, r.saved?.items?.[s], r.equipped?.[s]),
            ]),
          ),
        );
      })
      .catch((e: any) => setMsg({ err: e.message }));
  }, [open, code]);

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return heroes.filter((h) => h.isNew).slice(0, 8);
    return heroes.filter((h) => h.name.toLowerCase().includes(s)).slice(0, 8);
  }, [heroes, q]);

  if (!open) return null;
  const rules = list?.rules;
  const hero = heroes.find((h) => h.code === code) || list?.heroes.find((h) => h.code === code);
  const filled = SLOTS.filter((s) => pieces[s] && (pieces[s].mode !== "ref" || pieces[s].ref)).length;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const items = Object.fromEntries(SLOTS.map((s) => [s, pieces[s]?.mode === "ref" && !pieces[s].ref ? null : toBody(pieces[s])]));
      const r = await manualGearApi.save(code, { owned, items });
      onSaved?.(r.gear);
      setMsg({ ok: `Salvo. ${r.name} já conta como seu, com ${Object.keys(r.equipped || {}).length} peça(s), em todas as abas.` });
      reload();
    } catch (e: any) {
      setMsg({ err: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function doExport() {
    setMsg(null);
    try {
      const r = await manualGearApi.exportText(code);
      setShare({ mode: "export", text: r.text });
      navigator.clipboard
        ?.writeText(r.text)
        .then(() => setMsg({ ok: "Código copiado. Ele leva a build salva (salve antes se mudou algo)." }))
        .catch(() => {});
    } catch (e: any) {
      setMsg({ err: e.message });
    }
  }
  async function doImport() {
    setMsg(null);
    try {
      const r = await manualGearApi.importText(share?.text || "");
      imported.current = { code: r.code, pieces: r.pieces };
      if (r.code === code) {
        imported.current = null;
        setPieces(
          Object.fromEntries(
            SLOTS.map((s) => [
              s,
              r.pieces[s] ? toDraft(s, r.pieces[s].ref ? { ref: r.pieces[s].ref } : r.pieces[s], r.pieces[s].item) : null,
            ]),
          ),
        );
      } else setCode(r.code);
      setShare(null);
      const refs = Object.values<any>(r.pieces).filter((p) => p.ref).length;
      setMsg({
        ok: `Build de ${r.name} carregada (${Object.keys(r.pieces).length} peça(s)${refs ? `, ${refs} achada(s) no seu gear.txt` : ""}). Confira e clique em Salvar.`,
      });
    } catch (e: any) {
      setMsg({ err: e.message });
    }
  }
  async function remove() {
    setBusy(true);
    try {
      const r = await manualGearApi.remove(code);
      onSaved?.(r.gear);
      setMsg({ ok: "Cadastro manual apagado." });
      setCode(null);
      reload();
    } catch (e: any) {
      setMsg({ err: e.message });
    } finally {
      setBusy(false);
    }
  }

  const saved = code && list?.heroes.some((h) => h.code === code);
  const footer = (
    <>
      {saved && (
        <Button onClick={remove} disabled={busy}>
          Apagar cadastro
        </Button>
      )}
      <Button onClick={() => setShare({ mode: "import", text: "" })} title="Carregar uma build a partir de um código E7GEAR1:">
        Importar código
      </Button>
      {saved && (
        <Button onClick={doExport} title="Gerar um código com a build salva deste herói">
          Exportar código
        </Button>
      )}
      <span className={cx("grow")} />
      <Button onClick={() => setOpen(false)}>Fechar</Button>
      <Button variant="primary" disabled={!code || busy} onClick={save}>
        {busy ? "Salvando..." : "Salvar"}
      </Button>
    </>
  );
  return (
    // O Modal (Radix) fecha com Esc e com clique fora.
    <Modal open={open} onOpenChange={setOpen} title="Gear manual" size="lg" className={cx("mg-card")} footer={footer}>
      <p className={cx("muted small modal-sub")}>
        Para herói que o gear.txt do Fribbels ainda não traz (ex.: lançado hoje). Diga que ele está na sua conta e quais peças ele usa: do
        seu inventário ou digitadas. Vale em todas as abas junto com o gear.txt. Ao enviar um gear.txt novo, sai daqui o que o arquivo já
        trouxer (o herói ou a peça); fica só o que ainda não existe nele. Use Exportar/Importar código para guardar ou passar a build
        adiante.
      </p>
      <div className={cx("mg-body")}>
        <aside className={cx("mg-side")}>
          <Input placeholder="Buscar herói (nome em inglês)" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className={cx("mg-found")}>
            {!q && found.length > 0 && <span className={cx("muted small")}>Lançamentos recentes</span>}
            {found.map((h) => (
              <Button
                key={h.code}
                className={cx(`mg-hero ${code === h.code ? "on" : ""}`)}
                onClick={() => {
                  setCode(h.code);
                  setQ("");
                  setMsg(null);
                }}
              >
                <img src={ICON(h.code)} alt="" /> {h.name}
              </Button>
            ))}
          </div>
          {list?.heroes.length > 0 && (
            <>
              <span className={cx("muted small")}>Cadastrados</span>
              {list.heroes.map((h) => (
                <Button
                  key={h.code}
                  className={cx(`mg-hero ${code === h.code ? "on" : ""}`)}
                  onClick={() => {
                    setCode(h.code);
                    setMsg(null);
                  }}
                >
                  <img src={ICON(h.code)} alt="" /> {h.name}
                  <span className={cx("muted small")}> · {Object.keys(h.equipped || {}).length}/6</span>
                  {h.missing?.length > 0 && (
                    <span className={cx("warn small")} title="Peças que sumiram no gear.txt novo">
                      {" "}
                      ⚠
                    </span>
                  )}
                </Button>
              ))}
            </>
          )}
        </aside>
        <div className={cx("mg-main")}>
          {!code || !rules ? (
            <p className={cx("muted")}>Escolha um herói à esquerda.</p>
          ) : (
            <>
              <div className={cx("row")}>
                <img className={cx("mg-face")} src={ICON(code)} alt="" />
                <b>{hero?.name || code}</b>
                <label>
                  <input type="checkbox" checked={owned} onChange={(e) => setOwned(e.target.checked)} /> Tenho esse herói
                </label>
                <span className={cx("grow")} />
                <span className={cx("muted small")}>{filled}/6 peças</span>
              </div>
              {!list.hasFile && (
                <p className={cx("warn small")}>Sem gear.txt importado: dá para digitar as peças, mas não escolher do inventário.</p>
              )}
              <div className={cx("mg-slots pane")}>
                {SLOTS.map((s) => (
                  <SlotCard
                    key={s}
                    slot={s}
                    d={pieces[s]}
                    rules={rules}
                    hasFile={list.hasFile}
                    onChange={(v) => setPieces((p) => ({ ...p, [s]: v }))}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {share && (
        <div className={cx("mg-share")}>
          <span className={cx("small muted")}>
            {share.mode === "export" ? "Código da build (já copiado):" : "Cole o código (começa com E7GEAR1:)"}
          </span>
          <textarea
            rows={3}
            value={share.text}
            readOnly={share.mode === "export"}
            autoFocus
            onFocus={(e) => share.mode === "export" && e.target.select()}
            onChange={(e) => setShare({ ...share, text: e.target.value })}
          />
          <div className={cx("row")}>
            {share.mode === "import" && (
              <Button variant="primary" disabled={!share.text.trim()} onClick={doImport}>
                Carregar
              </Button>
            )}
            <Button onClick={() => setShare(null)}>Fechar</Button>
          </div>
        </div>
      )}
      {msg && <p className={cx(msg.err ? "err small" : "modal-ok")}>{msg.err || `✓ ${msg.ok}`}</p>}
    </Modal>
  );
}
