import { useMemo, useState } from "react";
import { analyzeMatchup } from "./matchup";
import { Button, HeroIcon, bindStyles } from "../../ui";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

/** Formulário de nota: para um ataque da lista (attack) ou para um time seu (escolhe os heróis). */
/** Leitura do kit: quem countera quem, ameaças, o que fazer e o que evitar. */
export function Matchup({ attack, defense, kits }: any) {
  const m = useMemo(() => analyzeMatchup(attack, defense, kits || {}), [attack, defense, kits]);
  if (m.empty) return <p className={cx("muted small")}>Sem o kit desses heróis ainda. Clique em Sync para baixar.</p>;
  const Line = ({ x, kind }: any) => (
    <li className={cx(`g-mu-line ${kind}`)}>
      <span className={cx("g-mu-icons")}>
        {(kind === "threat" ? x.d : x.a).map((c) => (
          <HeroIcon key={c} code={c} size={22} />
        ))}
        {x.a.length > 0 && x.d.length > 0 && <span className={cx("g-mu-arrow")}>→</span>}
        {(kind === "threat" ? x.a : x.d).map((c) => (
          <HeroIcon key={c} code={c} size={22} />
        ))}
      </span>
      <span>{x.text}</span>
    </li>
  );
  return (
    <div className={cx("g-mu")}>
      <div className={cx("g-mu-grid")}>
        <div>
          <h5>✔ Seu time countera</h5>
          {m.counters.length ? (
            <ul>
              {m.counters.map((x, i) => (
                <Line key={i} x={x} kind="good" />
              ))}
            </ul>
          ) : (
            <p className={cx("muted small")}>Nenhum counter direto no kit: esse time ganha mais no dano e na velocidade.</p>
          )}
        </div>
        <div>
          <h5>⚠ A defesa countera você</h5>
          {m.threats.length ? (
            <ul>
              {m.threats.map((x, i) => (
                <Line key={i} x={x} kind="threat" />
              ))}
            </ul>
          ) : (
            <p className={cx("muted small")}>Nada no kit da defesa pega seu time em cheio.</p>
          )}
        </div>
      </div>
      {m.focus && (
        <p className={cx("g-mu-focus")}>
          <HeroIcon code={m.focus.code} size={26} /> <b>Mate primeiro: {m.focus.name}</b>{" "}
          <span className={cx("muted small")}>({m.focus.why.join(", ")})</span>
        </p>
      )}
      <div className={cx("g-mu-grid")}>
        {m.do.length > 0 && (
          <div>
            <h5>O que fazer</h5>
            <ul className={cx("g-mu-plain")}>
              {m.do.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        {m.avoid.length > 0 && (
          <div>
            <h5>O que evitar</h5>
            <ul className={cx("g-mu-plain avoid")}>
              {m.avoid.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className={cx("muted small g-note")}>
        Leitura automática do kit (buffs, debuffs e efeitos de cada skill no EpicSevenBuilds), não da luta: confira com o placar e as notas.
        {m.missing.length > 0 && ` Sem kit: ${m.missing.join(", ")}.`}
      </p>
    </div>
  );
}

/** Botão que abre a leitura do kit embaixo de um time (dicas e relatos). */
export function MatchupToggle({ attack, defense, kits }: any) {
  const [open, setOpen] = useState(false);
  const m = useMemo(() => analyzeMatchup(attack, defense, kits || {}), [attack, defense, kits]);
  if (m.empty) return null;
  return (
    <div className={cx("g-mu-toggle")}>
      <Button className={cx("g-link")} onClick={() => setOpen(!open)}>
        ⚔ Quem countera quem <span className={cx("good")}>✔{m.counters.length}</span> <span className={cx("bad")}>⚠{m.threats.length}</span>{" "}
        {open ? "▴" : "▾"}
      </Button>
      {open && <Matchup attack={attack} defense={defense} kits={kits} />}
    </div>
  );
}
