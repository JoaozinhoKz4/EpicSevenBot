import { useState } from "react";
import { Button, HeroIcon, bindStyles } from "../../ui";
import { gvgApi } from "../../api";
import { fmtWhen } from "./shared";
import { ArtChip, HeroFilter, Team } from "./TeamParts";
import { ArtifactOptions } from "./ArtifactOptions";
import { Matchup } from "./MatchupView";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

export function NoteCard({ n, heroesByCode, arts, owned, onDelete, showTeam }: any) {
  const team = (n.heroes || n.attack.split("+")).map((c) => heroesByCode.get(c) || { code: c, name: c });
  return (
    <div className={cx(`g-tip g-note-card ${n.result || ""}`)}>
      <div className={cx("row")}>
        {showTeam && <Team team={team} owned={owned} size={28} names arts={arts} chosen={n.artifacts} />}
        <span className={cx("grow")} />
        {n.result === "win" && <span className={cx("g-res win")}>✓ Venci</span>}
        {n.result === "loss" && <span className={cx("g-res loss")}>✗ Perdi</span>}
        <span className={cx("muted small")}>{fmtWhen(n.at)}</span>
        <Button className={cx("g-x")} onClick={() => onDelete(n.id)} title="Apagar nota">
          ×
        </Button>
      </div>
      {!showTeam && n.artifacts && (
        <div className={cx("g-note-arts")}>
          {Object.entries(n.artifacts).map(([code, name]) => (
            <span key={code} className={cx("g-note-art")}>
              <HeroIcon code={code} size={18} />{" "}
              <ArtChip opt={(arts[code] || []).find((o) => o.name === name) || { name, code: null }} compact />
            </span>
          ))}
        </div>
      )}
      {n.text && <p>{n.text}</p>}
    </div>
  );
}

export function NoteForm({ defId, attack, pickHeroes, arts, onSaved, onCancel, defense, kits }: any) {
  const [heroes, setHeroes] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [result, setResult] = useState<any>(null);
  const [chosen, setChosen] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const own = !attack;
  const team = own ? heroes.map((c) => pickHeroes.find((h) => h.code === c) || { code: c, name: c }) : attack.heroes;
  async function save() {
    setBusy(true);
    setErr("");
    try {
      const artifacts = Object.fromEntries(Object.entries(chosen).filter(([, v]) => v));
      const r = await gvgApi.saveNote({ defId, attack: attack?.key, heroes: own ? heroes : undefined, text, result, artifacts });
      onSaved(r.notes);
      setText("");
      setResult(null);
      setChosen({});
      setHeroes([]);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={cx("g-noteform")}>
      {own && (
        <HeroFilter heroes={pickHeroes} value={heroes} onChange={setHeroes} placeholder="Os 3 heróis do seu ataque (nome em inglês)" />
      )}
      {team.length === 3 && (
        <>
          <p className={cx("muted small g-note")}>Artefatos sugeridos (clique para guardar na nota o que você usou):</p>
          <ArtifactOptions team={team} arts={arts} chosen={chosen} setChosen={setChosen} />
          {own && defense && (
            <>
              <p className={cx("muted small g-note")}>Esse time contra a defesa, pelo kit:</p>
              <Matchup attack={team} defense={defense} kits={kits} />
            </>
          )}
        </>
      )}
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ordem das skills, velocidades, quem cortar primeiro, o que deu errado..."
      />
      <div className={cx("row")}>
        <Button className={cx(`g-resbtn ${result === "win" ? "on win" : ""}`)} onClick={() => setResult(result === "win" ? null : "win")}>
          ✓ Venci
        </Button>
        <Button
          className={cx(`g-resbtn ${result === "loss" ? "on loss" : ""}`)}
          onClick={() => setResult(result === "loss" ? null : "loss")}
        >
          ✗ Perdi
        </Button>
        <span className={cx("grow")} />
        {onCancel && <Button onClick={onCancel}>Cancelar</Button>}
        <Button variant="primary" disabled={busy || (own && heroes.length < 3) || (!text.trim() && !result)} onClick={save}>
          {busy ? "Salvando..." : "Salvar nota"}
        </Button>
      </div>
      {err && <p className={cx("err small")}>{err}</p>}
    </div>
  );
}
