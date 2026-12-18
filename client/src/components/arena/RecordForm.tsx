import { useEffect, useRef, useState } from "react";
import { revealInPane } from "../../constants";
import { HeroFilter } from "../gvg/TeamParts";
import { Button, Input } from "../../ui";
import { arenaApi } from "../../api";
import { cx } from "./shared";

/** Formulário de registro: copiar do Guia de Estratégia do jogo ou anotar uma luta sua. */
export function RecordForm({ def, pickHeroes, preset, onSaved }: any) {
  const [kind, setKind] = useState("guia");
  const [heroes, setHeroes] = useState<any[]>([]);
  const [rate, setRate] = useState("");
  const [battles, setBattles] = useState("");
  const [result, setResult] = useState<any>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef<any>(null);

  useEffect(() => {
    if (!preset) return;
    setHeroes(preset.codes);
    setKind(preset.kind || "luta");
    setTimeout(() => box.current && revealInPane(box.current, { align: "center" }), 30);
  }, [preset]);
  useEffect(() => {
    setHeroes([]);
    setRate("");
    setBattles("");
    setResult(null);
    setText("");
    setErr("");
  }, [def.id]);

  const ready = heroes.length >= 1 && (kind === "guia" ? rate !== "" : Boolean(result));
  async function save() {
    setBusy(true);
    setErr("");
    try {
      const r = await arenaApi.saveRecord({ defId: def.id, attack: heroes, kind, rate, battles, result, text });
      onSaved(r);
      setHeroes([]);
      setRate("");
      setBattles("");
      setResult(null);
      setText("");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={cx("g-noteform a-form")} ref={box}>
      <div className={cx("g-modes a-kind")}>
        <Button
          className={cx(kind === "guia" ? "on" : "")}
          onClick={() => setKind("guia")}
          title="Copiar um time do Guia de Estratégia que o jogo mostra nessa defesa"
        >
          📋 Do Guia do jogo
        </Button>
        <Button className={cx(kind === "luta" ? "on" : "")} onClick={() => setKind("luta")} title="Anotar uma luta sua">
          ⚔ Minha luta
        </Button>
      </div>
      <HeroFilter heroes={pickHeroes} value={heroes} onChange={setHeroes} max={4} placeholder="Heróis do ataque (nome em inglês, até 4)" />
      {kind === "guia" ? (
        <div className={cx("row")}>
          <label className={cx("small")}>
            Vitória{" "}
            <Input className={cx("a-num")} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="87,5" />{" "}
            %
          </label>
          <label className={cx("small")}>
            Lutas{" "}
            <Input
              className={cx("a-num")}
              inputMode="numeric"
              value={battles}
              onChange={(e) => setBattles(e.target.value.replace(/\D/g, ""))}
              placeholder="1234"
            />
          </label>
          <span className={cx("muted small")}>Se já tiver esse time, o número novo substitui o antigo.</span>
        </div>
      ) : (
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
        </div>
      )}
      <textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Opcional: ordem das skills, velocidades, quem cortar primeiro..."
      />
      <div className={cx("row")}>
        <span className={cx("grow")} />
        <Button variant="primary" disabled={busy || !ready} onClick={save}>
          {busy ? "Salvando..." : "Salvar"}
        </Button>
      </div>
      {err && <p className={cx("err small")}>{err}</p>}
    </div>
  );
}
