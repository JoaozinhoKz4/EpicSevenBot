import { useEffect, useMemo, useState } from "react";
import { analyzeMatchup } from "./matchup";
import { Button, HeroIcon, bindStyles } from "../../ui";
import { POS_PT, fmtDay, fmtInt, haveCount, uniqSets } from "./shared";
import { ArtChip, Have, RateBar, Team } from "./TeamParts";
import { ArtifactOptions } from "./ArtifactOptions";
import { NoteCard, NoteForm } from "./Notes";
import { Matchup, MatchupToggle } from "./MatchupView";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

export function CounterRow({ c, d, owned, arts, kits, notes, open, onToggle, pickHeroes, heroesByCode, onNotes, onDeleteNote }: any) {
  const can = owned.size && haveCount(c.heroes, owned) === 3;
  const mine = notes.filter((n) => n.attack === c.key);
  const wins = mine.filter((n) => n.result === "win").length;
  const losses = mine.filter((n) => n.result === "loss").length;
  const mu = useMemo(() => analyzeMatchup(c.heroes, d.heroes, kits || {}), [c.heroes, d.heroes, kits]);
  return (
    <div className={cx(`g-counter-wrap ${open ? "open" : ""}`)}>
      <Button
        className={cx(`g-counter ${can ? "can" : ""}`)}
        onClick={onToggle}
        title={open ? "Fechar" : "Ver quem countera quem, artefatos e notas"}
      >
        <Team team={c.heroes} owned={owned} size={36} names arts={arts} />
        <span className={cx("g-wl")} title="Vitórias – derrotas do ataque">
          {fmtInt(c.w)}–{fmtInt(c.l)}
        </span>
        <RateBar rate={c.rate} battles={c.battles} />
        <span className={cx("g-counter-side")}>
          <Have team={c.heroes} owned={owned} />
          {!mu.empty && (
            <span
              className={cx("g-tag mu")}
              title={`Pelo kit: ${mu.counters.length} counter(s) do seu time, ${mu.threats.length} ameaça(s) da defesa`}
            >
              <span className={cx("good")}>✔{mu.counters.length}</span> <span className={cx("bad")}>⚠{mu.threats.length}</span>
            </span>
          )}
          {mine.length > 0 && (
            <span className={cx("g-tag note")} title={`Suas notas: ${wins} vitória(s), ${losses} derrota(s)`}>
              📝 {mine.length}
            </span>
          )}
          <span className={cx("g-caret")}>{open ? "▴" : "▾"}</span>
        </span>
      </Button>
      {open && (
        <div className={cx("g-counter-more")}>
          <h4>Quem countera quem</h4>
          <Matchup attack={c.heroes} defense={d.heroes} kits={kits} />
          <h4>Artefatos</h4>
          <ArtifactOptions team={c.heroes} arts={arts} />
          <h4>Suas notas desse ataque</h4>
          {mine.map((n) => (
            <NoteCard key={n.id} n={n} heroesByCode={heroesByCode} arts={arts} owned={owned} onDelete={onDeleteNote} />
          ))}
          <NoteForm defId={d.id} attack={c} pickHeroes={pickHeroes} arts={arts} kits={kits} onSaved={onNotes} />
        </div>
      )}
    </div>
  );
}

export function CounterTable({ d, counters, owned, onlyMine, ...rest }: any) {
  const [open, setOpen] = useState<any>(null);
  useEffect(() => setOpen(null), [d.id]);
  const list = onlyMine && owned.size ? counters.filter((c) => haveCount(c.heroes, owned) === 3) : counters;
  if (!list.length) {
    return (
      <p className={cx("muted small")}>
        {onlyMine && counters.length ? "Nenhum desses times dá para montar com a sua conta." : "Sem placar registrado."}
      </p>
    );
  }
  return (
    <div className={cx("g-counters")}>
      {list.map((c) => (
        <CounterRow
          key={c.key}
          c={c}
          d={d}
          owned={owned}
          open={open === c.key}
          onToggle={() => setOpen(open === c.key ? null : c.key)}
          {...rest}
        />
      ))}
    </div>
  );
}

export function CommunityCard({ c, owned, arts, defense, kits }: any) {
  return (
    <div className={cx("g-tip")}>
      <div className={cx("row")}>
        {c.loadout?.length ? (
          <div className={cx("g-loadout")}>
            {c.loadout.map((l, i) => (
              <div key={i} className={cx("g-load")}>
                <HeroIcon code={l.code} size={30} dim={owned.size > 0 && l.code && !owned.has(l.code)} />
                <span className={cx("g-load-txt")}>
                  <b>{l.name}</b>
                  <span className={cx("muted small")}>
                    {[
                      l.position ? POS_PT[l.position] || l.position : null,
                      l.spd ? `${l.spd} vel.` : null,
                      l.sets?.length ? uniqSets(l.sets) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {l.artifact && (
                  <ArtChip
                    opt={(arts[l.code] || []).find((o) => o.name === l.artifact.name) || { name: l.artifact.name, code: l.artifact.code }}
                    level={l.artifact.level}
                  />
                )}
              </div>
            ))}
          </div>
        ) : (
          <Team team={c.heroes} owned={owned} size={32} names arts={arts} />
        )}
        <span className={cx("grow")} />
        <Have team={c.heroes} owned={owned} />
      </div>
      {c.tip && <p>{c.tip}</p>}
      {(c.author || c.date) && (
        <p className={cx("muted small g-by")}>{[c.author, c.date ? fmtDay(c.date) : null].filter(Boolean).join(" · ")}</p>
      )}
      {defense && <MatchupToggle attack={c.heroes} defense={defense} kits={kits} />}
    </div>
  );
}
