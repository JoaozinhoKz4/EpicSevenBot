import { useEffect, useMemo, useState } from "react";
import { Team } from "../gvg/TeamParts";
import { OWN_WEIGHT, rankAttacks } from "./arenaRank";
import { Button } from "../../ui";
import { arenaApi } from "../../api";
import { cx } from "./shared";
import { RecordForm } from "./RecordForm";
import { AttackRow } from "./AttackParts";
import { GvgIdea } from "./GvgIdea";

export function DefenseDetail({ def, data, owned, pickHeroes, hero, onPayload, onDelete }: any) {
  const [open, setOpen] = useState<any>(null);
  const [preset, setPreset] = useState<any>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  useEffect(() => {
    setOpen(null);
    setPreset(null);
  }, [def.id]);
  const kits = data.kits;
  const arts = data.artifacts || {};
  const ranked = useMemo(() => rankAttacks(def, data.records, kits, hero), [def, data.records, kits, hero]);
  const pool = useMemo(() => (owned.size ? [...owned] : Object.keys(kits || {})), [owned, kits]);
  const full = { ...def, team: def.heroes.map(hero) };
  const list = onlyMine && owned.size ? ranked.filter((a) => a.codes.every((c) => owned.has(c))) : ranked;

  async function quick(codes, result) {
    try {
      onPayload(await arenaApi.saveRecord({ defId: def.id, attack: codes, kind: "luta", result }));
    } catch {
      /* o formulário mostra os erros */
    }
  }
  async function del(id) {
    onPayload(await arenaApi.removeRecord(id));
  }
  return (
    <div className={cx("g-detail")}>
      <div className={cx("g-detail-head")}>
        <Team team={full.team} owned={owned} size={60} names />
        <div className={cx("g-detail-stats")}>
          <span className={cx("chip")}>
            Ataques registrados: <b>{ranked.length}</b>
          </span>
          {owned.size > 0 && (
            <span className={cx("chip")}>
              Você tem:{" "}
              <b>
                {def.heroes.filter((c) => owned.has(c)).length}/{def.heroes.length}
              </b>
            </span>
          )}
          <span className={cx("grow")} />
          <Button className={cx("g-link")} onClick={() => onDelete(def.id)} title="Apaga a defesa e os registros dela">
            🗑 Apagar defesa
          </Button>
        </div>
      </div>

      <section className={cx("g-block")}>
        <div className={cx("row")}>
          <h3 className={cx("grow")}>Melhores ataques</h3>
          {owned.size > 0 && ranked.length > 0 && (
            <label className={cx("small")}>
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Só os que eu consigo montar
            </label>
          )}
        </div>
        <p className={cx("muted small g-note")}>
          Ordenados pela chance de vitória com margem de segurança: muitas lutas valem mais que poucas. Os números do Guia do jogo entram
          como estão; cada luta sua vale {OWN_WEIGHT} lutas do guia. A leitura dos kits (✔ counters, ⚠ ameaças) só desempata.
        </p>
        {list.length ? (
          <div className={cx("g-counters")}>
            {list.map((a, i) => (
              <AttackRow
                key={a.key}
                a={a}
                i={i}
                def={full}
                owned={owned}
                arts={arts}
                kits={kits}
                open={open === a.key}
                onToggle={() => setOpen(open === a.key ? null : a.key)}
                onQuick={quick}
                onDelete={del}
              />
            ))}
          </div>
        ) : (
          <p className={cx("muted small")}>
            {ranked.length
              ? "Nenhum desses times dá para montar com a sua conta."
              : "Nenhum ataque registrado ainda. Copie os times do Guia de Estratégia do jogo no formulário abaixo."}
          </p>
        )}
      </section>

      <section className={cx("g-block")}>
        <h3>Registrar ataque</h3>
        <p className={cx("muted small g-note")}>
          No jogo, abra essa defesa na Arena e toque em <b>Guia de Estratégia</b> (aparece abaixo da liga Lenda). Copie aqui cada time com a
          % de vitória e o nº de lutas. Depois de lutar, marque se venceu.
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
              <GvgIdea
                key={idea.defId}
                idea={idea}
                def={def}
                owned={owned}
                kits={kits}
                hero={hero}
                pool={pool}
                onUse={(codes) => setPreset({ codes, kind: "luta", t: Date.now() })}
              />
            ))}
          </div>
        ) : (
          <p className={cx("muted small")}>
            Nenhum trio dessa defesa está nos dados de GvG. Rode o Sync na aba GvG ou busque o trio por lá.
          </p>
        )}
      </section>
    </div>
  );
}
