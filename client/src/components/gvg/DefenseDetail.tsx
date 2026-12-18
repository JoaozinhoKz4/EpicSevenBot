import { useCallback, useEffect, useMemo, useState } from "react";
import { gvgApi } from "../../api";
import { TAKINHA_GVG, codesOf, fmtDay, fmtInt, haveCount, pct, plural } from "./shared";
import { Have, RateBar, Team } from "./TeamParts";
import { NoteCard, NoteForm } from "./Notes";
import { MatchupToggle } from "./MatchupView";
import { CommunityCard, CounterTable } from "./Counters";
import styles from "./gvg.module.css";
import { Button, bindStyles } from "../../ui";

const cx = bindStyles(styles);

export function DefenseDetail({
  d,
  data,
  owned,
  onlyMine,
  setOnlyMine,
  onSelect,
  pickHeroes,
  heroesByCode,
  notes,
  onNotes,
  onLookup,
  lookingUp,
}: any) {
  const [adding, setAdding] = useState(false);
  useEffect(() => setAdding(false), [d?.id]);
  const similar = useMemo(() => {
    if (!d) return [];
    const mine = new Set(codesOf(d.heroes));
    return data.defenses
      .filter((x) => x.id !== d.id && codesOf(x.heroes).filter((c) => mine.has(c)).length >= 2)
      .filter((x) => x.counters.length || x.community.length)
      .slice(0, 6);
  }, [d, data]);
  const delNote = useCallback(
    async (id) => {
      const r = await gvgApi.removeNote(id);
      onNotes(r.notes);
    },
    [onNotes],
  );

  if (!d) return <div className={cx("g-empty muted")}>Escolha uma defesa na lista para ver os times que a derrubam.</div>;
  const arts = data.artifacts || {};
  const defNotes = notes.filter((n) => n.defId === d.id);
  const listed = new Set([...d.counters.map((c) => c.key)]);
  const ownNotes = defNotes.filter((n) => !listed.has(n.attack));
  const nothing = !d.counters.length && !d.community.length && !d.reports.length;
  const shared = { owned, arts, kits: data.kits, notes: defNotes, pickHeroes, heroesByCode, onNotes, onDeleteNote: delNote };
  return (
    <div className={cx("g-detail")}>
      <div className={cx("g-detail-head")}>
        <Team team={d.heroes} owned={owned} size={60} names />
        <div className={cx("g-detail-stats")}>
          {d.rank ? (
            <span className={cx("chip")}>
              Top 50: <b>#{d.rank}</b>
            </span>
          ) : (
            <span className={cx("chip")}>Fora do top 50</span>
          )}
          {d.battles != null && (
            <span className={cx("chip")}>
              Lutas: <b>{fmtInt(d.battles)}</b>
            </span>
          )}
          {d.holdRate != null && (
            <span className={cx("chip")} title="Defesas que seguraram o ataque">
              Segurou: <b>{pct(d.holdRate)}</b> ({fmtInt(d.holds)})
            </span>
          )}
          {d.bestRate != null && !d.battles && (
            <span className={cx("chip")}>
              Melhor ataque: <b>{pct(d.bestRate)}</b>
            </span>
          )}
          {owned.size > 0 && (
            <span className={cx("chip")}>
              Você tem: <b>{haveCount(d.heroes, owned)}/3</b>
            </span>
          )}
        </div>
        <div className={cx("row g-links")}>
          <a className={cx("g-link")} href={d.url} target="_blank" rel="noreferrer">
            Ver no E7GW ↗
          </a>
          <a className={cx("g-link")} href={TAKINHA_GVG} target="_blank" rel="noreferrer">
            Relatos no EpicSevenBuilds ↗
          </a>
          <Button
            className={cx("g-link")}
            disabled={lookingUp}
            onClick={() => onLookup(d.heroes.map((h) => h.name))}
            title="Baixa só essa defesa do E7GW agora"
          >
            {lookingUp ? (
              <>
                <span className={cx("spinner")} /> Buscando...
              </>
            ) : (
              "↻ Buscar essa defesa no E7GW"
            )}
          </Button>
        </div>
      </div>

      {nothing && (
        <p className={cx("warn")}>
          {d.fetched
            ? "O E7GW não tem times registrados para essa defesa."
            : "Essa defesa ainda não foi baixada. Clique em “Buscar essa defesa no E7GW”."}
        </p>
      )}

      {d.counters.length > 0 && (
        <section className={cx("g-block")}>
          <div className={cx("row")}>
            <h3 className={cx("grow")}>Times que derrubam essa defesa</h3>
            {owned.size > 0 && (
              <label className={cx("small")}>
                <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Só os que eu consigo montar
              </label>
            )}
          </div>
          <p className={cx("muted small g-note")}>
            Placar real de Guerra de Guildas (relatório do e7bot{d.captured ? ` de ${fmtDay(d.captured)}` : ""}), dos mais usados para os
            menos. Embaixo de cada herói vai o artefato mais usado. Clique num time para ver as outras opções de artefato e anotar como foi.
          </p>
          <CounterTable d={d} counters={d.counters} onlyMine={onlyMine} {...shared} />
        </section>
      )}

      <section className={cx("g-block")}>
        <div className={cx("row")}>
          <h3 className={cx("grow")}>Suas notas{ownNotes.length ? ` (${ownNotes.length})` : ""}</h3>
          {!adding && <Button onClick={() => setAdding(true)}>+ Adicionar meu ataque</Button>}
        </div>
        {!ownNotes.length && !adding && (
          <p className={cx("muted small g-note")}>
            Anote um ataque que você usou contra essa defesa (time, artefatos, ordem das skills). Notas de um time da lista ficam dentro
            dele.
          </p>
        )}
        <div className={cx("g-tips")}>
          {ownNotes.map((n) => (
            <NoteCard key={n.id} n={n} heroesByCode={heroesByCode} arts={arts} owned={owned} onDelete={delNote} showTeam />
          ))}
        </div>
        {adding && (
          <NoteForm
            defId={d.id}
            defense={d.heroes}
            kits={data.kits}
            pickHeroes={pickHeroes}
            arts={arts}
            onSaved={(n) => {
              onNotes(n);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
      </section>

      {d.community.length > 0 && (
        <section className={cx("g-block")}>
          <h3>Dicas da comunidade (E7GW)</h3>
          <div className={cx("g-tips")}>
            {d.community.map((c) => (
              <CommunityCard key={c.id} c={c} owned={owned} arts={arts} defense={d.heroes} kits={data.kits} />
            ))}
          </div>
        </section>
      )}

      {d.reports.length > 0 && (
        <section className={cx("g-block")}>
          <h3>Relatos do EpicSevenBuilds</h3>
          <p className={cx("muted small g-note")}>Lutas contadas por jogadores no site. Poucas amostras: use como pista, não como regra.</p>
          <div className={cx("g-counters")}>
            {d.reports.map((r) => (
              <div key={r.key} className={cx("g-counter static")}>
                <Team team={r.heroes} owned={owned} size={32} names arts={arts} />
                <span className={cx("g-wl")}>
                  {fmtInt(r.w)}–{fmtInt(r.l)}
                </span>
                <RateBar rate={r.rate} battles={r.battles} />
                <Have team={r.heroes} owned={owned} />
                {r.notes && <p className={cx("g-rep-note small")}>{r.notes}</p>}
                <div className={cx("g-rep-mu")}>
                  <MatchupToggle attack={r.heroes} defense={d.heroes} kits={data.kits} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section className={cx("g-block")}>
          <h3>Defesas parecidas (2 heróis iguais)</h3>
          <p className={cx("muted small g-note")}>O mesmo núcleo costuma cair para os mesmos times. Clique para abrir.</p>
          <div className={cx("g-similar")}>
            {similar.map((s) => (
              <Button key={s.id} className={cx("g-sim")} onClick={() => onSelect(s.id)}>
                <Team team={s.heroes} size={28} />
                <span className={cx("g-sim-best")}>
                  {s.counters[0] ? (
                    <>
                      <Team team={s.counters[0].heroes} owned={owned} size={24} />
                      <span className={cx("small")}>{pct(s.counters[0].rate)}</span>
                    </>
                  ) : (
                    <span className={cx("muted small")}>{plural(s.community.length, "dica", "dicas")}</span>
                  )}
                </span>
              </Button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
