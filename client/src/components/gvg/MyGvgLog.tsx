import { useCallback, useEffect, useMemo, useState } from "react";
import { HeroFilter } from "./TeamParts";
import { Button, HeroIcon, Input, bindStyles } from "../../ui";
import { gvgApi } from "../../api";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

const fmt = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const Team = ({ codes, heroesByCode }: any) => (
  <span className={cx("gl-team")}>
    {(codes || []).map((c) => (
      <HeroIcon key={c} code={c} size={28} title={heroesByCode.get(c)?.name || c} />
    ))}
  </span>
);

/** Registrar uma defesa sua (o seu time na torre, quem atacou e se segurou). */
function DefenseForm({ pickHeroes, onSaved }: any) {
  const [heroes, setHeroes] = useState<any[]>([]);
  const [attackers, setAttackers] = useState<any[]>([]);
  const [result, setResult] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await gvgApi.saveDefense({ heroes, attackers, result, text });
      setAttackers([]);
      setResult("");
      setText("");
      onSaved(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={cx("gl-form")}>
      <h3>Registrar uma defesa</h3>
      <HeroFilter heroes={pickHeroes} value={heroes} onChange={setHeroes} placeholder="Seus 3 heróis na torre" />
      <HeroFilter heroes={pickHeroes} value={attackers} onChange={setAttackers} placeholder="Quem atacou (opcional)" />
      <div className={cx("row")}>
        <Button className={cx(result === "held" ? "on held" : "")} onClick={() => setResult("held")}>
          🛡 Segurou
        </Button>
        <Button className={cx(result === "fell" ? "on fell" : "")} onClick={() => setResult("fell")}>
          ✗ Caiu
        </Button>
        <Input
          className={cx("grow")}
          placeholder="Nota (opcional)"
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
        />
        <Button variant="primary" disabled={busy || heroes.length !== 3 || !result} onClick={save}>
          Salvar
        </Button>
      </div>
      {error && <p className={cx("err small")}>{error}</p>}
    </section>
  );
}

/** Histórico da conta na GvG: as suas defesas e os seus ataques. */
export default function MyGvgLog({ pickHeroes, heroesByCode, notes, onNotes, onSelectDefense }: any) {
  const [defs, setDefs] = useState<any>(null);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      gvgApi
        .defenses()
        .then(setDefs)
        .catch((e: any) => setError(e.message)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const removeDef = (id) =>
    gvgApi
      .removeDefense(id)
      .then(setDefs)
      .catch((e: any) => setError(e.message));
  const removeNote = (id) =>
    gvgApi
      .removeNote(id)
      .then((r) => onNotes(r.notes))
      .catch((e: any) => setError(e.message));

  const attacks = useMemo(() => [...notes].sort((a, b) => String(b.at).localeCompare(String(a.at))), [notes]);
  const atkStats = useMemo(() => {
    const w = attacks.filter((n) => n.result === "win").length;
    const l = attacks.filter((n) => n.result === "loss").length;
    return { w, l };
  }, [attacks]);
  const defTeam = (id) =>
    String(id || "")
      .split("+")
      .filter((c) => /^[a-z0-9_]+$/i.test(c));

  return (
    <div className={cx("gl")}>
      <h2>Meu histórico de GvG</h2>
      <p className={cx("muted small")}>Só a sua conta vê esses registros.</p>
      {error && <p className={cx("err small")}>{error}</p>}

      <DefenseForm pickHeroes={pickHeroes} onSaved={setDefs} />

      <section>
        <h3>Minhas defesas {defs ? <span className={cx("muted small")}>({defs.defenses.length})</span> : null}</h3>
        {defs?.teams?.length > 0 && (
          <div className={cx("gl-teams")}>
            {defs.teams.map((t) => (
              <div key={t.key} className={cx("gl-teamstat")}>
                <Team codes={t.heroes} heroesByCode={heroesByCode} />
                <span>
                  <b>{t.held}</b> seguraram · <b>{t.fell}</b> caíram
                </span>
                <span className={cx("muted small")}>{Math.round(t.rate * 100)}% segurando</span>
              </div>
            ))}
          </div>
        )}
        {defs && !defs.defenses.length && <p className={cx("muted small")}>Nenhuma defesa registrada.</p>}
        <div className={cx("gl-list")}>
          {(defs?.defenses || []).map((d) => (
            <div key={d.id} className={cx(`gl-row ${d.result}`)}>
              <span className={cx("small muted")}>{fmt(d.at)}</span>
              <Team codes={d.heroes} heroesByCode={heroesByCode} />
              <span className={cx("muted small")}>{d.attackers?.length ? "atacada por" : ""}</span>
              <Team codes={d.attackers} heroesByCode={heroesByCode} />
              <span className={cx(d.result === "held" ? "ok" : "err")}>{d.result === "held" ? "Segurou" : "Caiu"}</span>
              <span className={cx("small grow")}>{d.text}</span>
              <Button onClick={() => removeDef(d.id)} title="Apagar">
                🗑
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3>
          Meus ataques{" "}
          <span className={cx("muted small")}>
            ({attacks.length}
            {atkStats.w + atkStats.l ? ` · ${atkStats.w} vitórias, ${atkStats.l} derrotas` : ""})
          </span>
        </h3>
        <p className={cx("muted small")}>
          Ataques que você registrou na lista de cada defesa (aba Atacar → defesa → "Adicionar meu ataque").
        </p>
        {!attacks.length && <p className={cx("muted small")}>Nenhum ataque registrado.</p>}
        <div className={cx("gl-list")}>
          {attacks.map((n) => (
            <div key={n.id} className={cx(`gl-row ${n.result === "win" ? "held" : n.result === "loss" ? "fell" : ""}`)}>
              <span className={cx("small muted")}>{fmt(n.at)}</span>
              <Team codes={n.heroes || defTeam(n.attack)} heroesByCode={heroesByCode} />
              <span className={cx("muted small")}>contra</span>
              <Button className={cx("linkish")} onClick={() => onSelectDefense(n.defId)} title="Abrir a defesa">
                <Team codes={defTeam(n.defId)} heroesByCode={heroesByCode} />
              </Button>
              <span className={cx(n.result === "win" ? "ok" : n.result === "loss" ? "err" : "muted")}>
                {n.result === "win" ? "Venci" : n.result === "loss" ? "Perdi" : "Nota"}
              </span>
              <span className={cx("small grow")}>{n.text}</span>
              <Button onClick={() => removeNote(n.id)} title="Apagar">
                🗑
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
