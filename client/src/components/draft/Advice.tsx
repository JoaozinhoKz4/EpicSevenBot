import { Button, HeroIcon, bindStyles } from "../../ui";
import { wpClass } from "./shared";
import styles from "./draft.module.css";

const cx = bindStyles(styles);

export function Reasons({ list }: any) {
  if (!list?.length) return null;
  return (
    <div className={cx("d-reasons")}>
      {list.map((r, i) => (
        <span key={i} className={cx(`d-reason ${r.kind}`)}>
          {r.text} ({r.pp > 0 ? "+" : ""}
          {r.pp})
        </span>
      ))}
    </div>
  );
}

export function SuggestionList({ items, onPick, showWin = true, owned }: any) {
  if (!items?.length) return <p className={cx("muted small")}>Sem sugestões.</p>;
  return (
    <div className={cx("d-sugs")}>
      {items.map((h, i) => (
        <Button key={h.code} className={cx("d-sug")} onClick={() => onPick(h.code)} title="Clique para escolher">
          <span className={cx("d-rank")}>{i + 1}</span>
          <HeroIcon code={h.code} size={38} />
          <div className={cx("d-sug-body")}>
            <div className={cx("d-sug-name")}>
              {h.name}{" "}
              {owned?.has(h.code) && (
                <span className={cx("tick")} title="Na sua conta">
                  ✓
                </span>
              )}
            </div>
            <div className={cx("muted small")}>
              WR {h.wr}% · pick/ban {h.presence}%{h.postbanRate != null ? ` · pós-ban ${h.postbanRate}%` : ""}
              {h.deny > 0.5 ? ` · nega ${h.deny} pp ao oponente` : ""}
            </div>
            <Reasons list={h.reasons} />
          </div>
          {showWin && h.winProb != null && <span className={cx(`d-sug-wp pct ${wpClass(h.winProb)}`)}>{h.winProb}%</span>}
        </Button>
      ))}
    </div>
  );
}

export function Advice({ rec, ph, s, act, owned, heroes, filterLabel }: any) {
  if (!rec)
    return (
      <p className={cx("muted small")}>
        <span className={cx("spinner")} /> Calculando...
      </p>
    );
  if (ph.phase === "preban") {
    return (
      <>
        <h4>{ph.turn === "me" ? "Sugestões de pré-ban" : "Pré-bans mais comuns (o oponente provavelmente bane um destes)"}</h4>
        <p className={cx("muted small")}>
          O pré-ban tira o herói dos dois lados. Nota = força acima de 50% × presença no meta + taxa de pré-ban.
        </p>
        {filterLabel && (
          <p className={cx("warn")}>
            Os pré-bans consideram todos os heróis, porque são as ameaças do meta. O filtro "{filterLabel}" passa a valer nas sugestões dos
            seus picks, na etapa Draft.
          </p>
        )}
        <SuggestionList items={rec.prebans} onPick={act} showWin={false} owned={owned} />
      </>
    );
  }
  if (ph.phase === "pick") {
    const meTurn = ph.turn === "me";
    return (
      <>
        <h4>{meTurn ? "Melhores picks para você agora" : "Picks mais prováveis do oponente"}</h4>
        {rec.pair && (
          <div className={cx("d-pair")}>
            <span className={cx("muted small")}>{meTurn ? "Melhor dupla:" : "Dupla mais forte para ele:"}</span>
            {rec.pair.codes.map((c) => (
              <HeroIcon key={c} code={c} size={28} />
            ))}
            <b>{rec.pair.names.join(" + ")}</b>
            <span className={cx(`pct ${wpClass(meTurn ? rec.pair.winProb : 100 - rec.pair.winProb)}`)}>
              {meTurn ? rec.pair.winProb : (100 - rec.pair.winProb).toFixed(1)}% p/ você
            </span>
          </div>
        )}
        <SuggestionList items={rec.suggestions} onPick={act} showWin={meTurn} owned={meTurn ? owned : null} />
        <h4 className={cx("d-sub")}>{meTurn ? "De olho: o que o oponente vai querer" : "Seus melhores picks depois disso"}</h4>
        <SuggestionList items={rec.threats} onPick={() => {}} showWin={!meTurn} owned={meTurn ? null : owned} />
      </>
    );
  }
  if (ph.phase === "postban" || ph.phase === "result") {
    const pb = rec.postban;
    if (!pb) return null;
    return (
      <>
        <h4>Quem banir do oponente</h4>
        <p className={cx("muted small")}>
          Chance de vitória depois do pós-ban
          {s.postban.opp ? "" : `, supondo que ele bana ${heroes.get(pb.assumedOppBan)?.name || "o seu herói mais importante"}`}.
        </p>
        <div className={cx("d-sugs")}>
          {pb.myOptions.map((h, i) => (
            <Button
              key={h.code}
              className={cx(`d-sug ${s.postban.me === h.code ? "chosen" : ""}`)}
              disabled={ph.phase !== "postban" || ph.turn !== "me"}
              onClick={() => act(h.code)}
            >
              <span className={cx("d-rank")}>{i + 1}</span>
              <HeroIcon code={h.code} size={34} />
              <div className={cx("d-sug-body")}>
                <div className={cx("d-sug-name")}>{h.name}</div>
                <div className={cx("muted small")}>pós-ban histórico {h.postbanRate ?? "–"}%</div>
              </div>
              <span className={cx(`d-sug-wp pct ${wpClass(h.myWinProb)}`)}>{h.myWinProb}%</span>
            </Button>
          ))}
        </div>
        <h4 className={cx("d-sub")}>Qual herói seu o oponente deve banir</h4>
        <div className={cx("d-sugs")}>
          {pb.theirOptions.map((h, i) => (
            <Button
              key={h.code}
              className={cx(`d-sug ${s.postban.opp === h.code ? "chosen" : ""}`)}
              disabled={ph.phase !== "postban" || ph.turn !== "opp"}
              onClick={() => act(h.code)}
            >
              <span className={cx("d-rank")}>{i + 1}</span>
              <HeroIcon code={h.code} size={34} />
              <div className={cx("d-sug-body")}>
                <div className={cx("d-sug-name")}>{h.name}</div>
                <div className={cx("muted small")}>pós-ban histórico {h.postbanRate ?? "–"}%</div>
              </div>
              <span className={cx(`d-sug-wp pct ${wpClass(h.myWinProb)}`)}>{h.myWinProb}%</span>
            </Button>
          ))}
        </div>
      </>
    );
  }
  return null;
}

/* ---------------- Grade de heróis ---------------- */
