import { useMemo, useState } from "react";
import { rtaApi } from "../../api";
import { HeroSearch, Mini } from "./HistoryParts";
import styles from "./draft.module.css";
import { Button, Input, Select, bindStyles } from "../../ui";

const cx = bindStyles(styles);

/** Registrar uma partida que não passou pelo simulador: os dois times, pós-bans e resultado. */
export function MatchForm({ heroes, onSaved, onCancel }: any) {
  const [side, setSide] = useState("me");
  const [picks, setPicks] = useState({ me: [], opp: [] });
  // postban.me = herói do oponente que eu bani; postban.opp = herói meu que o oponente baniu.
  const [postban, setPostban] = useState({ me: null, opp: null });
  const [first, setFirst] = useState("me");
  const [result, setResult] = useState<any>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const used = useMemo(() => new Set([...picks.me, ...picks.opp]), [picks]);

  const add = (code) => {
    if (picks[side].length >= 5) return;
    const next = { ...picks, [side]: [...picks[side], code] };
    setPicks(next);
    if (side === "me" && next.me.length >= 5 && next.opp.length < 5) setSide("opp");
  };
  const remove = (s, code) => {
    setPicks((p) => ({ ...p, [s]: p[s].filter((c) => c !== code) }));
    setPostban((b) => ({ me: b.me === code ? null : b.me, opp: b.opp === code ? null : b.opp }));
  };
  const toggleBan = (s, code) => {
    const key = s === "me" ? "opp" : "me";
    setPostban((b) => ({ ...b, [key]: b[key] === code ? null : code }));
  };
  const save = () => {
    setBusy(true);
    setError("");
    rtaApi
      .saveDraft({ picks, postban, first, result, note })
      .then(() => onSaved())
      .catch((e: any) => setError(e.message))
      .finally(() => setBusy(false));
  };

  const team = (s, label) => {
    const banKey = s === "me" ? "opp" : "me";
    return (
      <div className={cx(`dh-form-team ${side === s ? "active" : ""}`)} onClick={() => setSide(s)}>
        <div className={cx("small muted")}>
          {label} ({picks[s].length}/5){side === s ? " · adicionando aqui" : ""}
        </div>
        <div className={cx("dh-team")}>
          {picks[s].map((c) => (
            <span key={c} className={cx("dh-slot")}>
              <Mini
                code={c}
                heroes={heroes}
                banned={postban[banKey] === c}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleBan(s, c);
                }}
                title={`${heroes.get(c)?.name || c}: clique para marcar ou desmarcar o pós-ban`}
              />
              <Button
                type="button"
                className={cx("dh-x")}
                title="Tirar"
                onClick={(e) => {
                  e.stopPropagation();
                  remove(s, c);
                }}
              >
                ×
              </Button>
            </span>
          ))}
          {!picks[s].length && <span className={cx("muted small")}>Clique aqui e busque os heróis.</span>}
        </div>
      </div>
    );
  };

  return (
    <div className={cx("dh-form")}>
      <div className={cx("dh-form-teams")}>
        {team("me", "Meu time")}
        <span className={cx("dh-vs muted")}>vs</span>
        {team("opp", "Oponente")}
      </div>
      <HeroSearch heroes={heroes} onPick={add} exclude={used} />
      <p className={cx("muted small")}>
        Clique no ícone de um herói para marcar o pós-ban (no seu time, o que o oponente baniu; no dele, o que você baniu).
      </p>
      <div className={cx("row")}>
        <label className={cx("small")}>
          1º pick
          <Select value={first} onChange={(e) => setFirst(e.target.value)}>
            <option value="me">Eu</option>
            <option value="opp">Oponente</option>
          </Select>
        </label>
        <Button type="button" className={cx(result === "win" ? "on win" : "")} onClick={() => setResult(result === "win" ? null : "win")}>
          ✓ Venci
        </Button>
        <Button
          type="button"
          className={cx(result === "loss" ? "on loss" : "")}
          onClick={() => setResult(result === "loss" ? null : "loss")}
        >
          ✗ Perdi
        </Button>
        <Input className={cx("grow")} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" />
      </div>
      {error && <p className={cx("err")}>{error}</p>}
      <div className={cx("row")}>
        <Button variant="primary" disabled={busy || !picks.me.length || !picks.opp.length} onClick={save}>
          Salvar partida
        </Button>
        <Button onClick={onCancel}>Cancelar</Button>
      </div>
    </div>
  );
}
