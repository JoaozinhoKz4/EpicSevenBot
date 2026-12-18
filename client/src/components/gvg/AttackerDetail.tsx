import { Button, HeroIcon, bindStyles } from "../../ui";
import { codesOf, fmtInt, haveCount, pct } from "./shared";
import { RateBar, Team } from "./TeamParts";
import { ArtifactOptions } from "./ArtifactOptions";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

export function AttackerDetail({ attacker, data, owned, onSelect }: any) {
  if (!attacker) return <div className={cx("g-empty muted")}>Escolha um atacante para ver os times e as defesas que ele derruba.</div>;
  const rows: any[] = [];
  for (const d of data.defenses) {
    for (const c of d.counters) if (codesOf(c.heroes).includes(attacker.code)) rows.push({ d, c });
  }
  rows.sort((a, b) => b.c.battles - a.c.battles);
  const opts = data.artifacts?.[attacker.code] || [];
  return (
    <div className={cx("g-detail")}>
      <div className={cx("g-detail-head")}>
        <span className={cx("g-team named")}>
          <span className={cx("g-hero")}>
            <HeroIcon code={attacker.code} size={60} />
            <span className={cx("g-hero-name")}>{attacker.name}</span>
          </span>
        </span>
        <div className={cx("g-detail-stats")}>
          <span className={cx("chip")}>
            Vitórias: <b>{fmtInt(attacker.w)}</b>
          </span>
          <span className={cx("chip")}>
            Aproveitamento: <b>{pct(attacker.rate)}</b>
          </span>
          <span className={cx("chip")}>
            Defesas derrubadas: <b>{attacker.defs}</b>
          </span>
          {owned.size > 0 && <span className={cx("chip")}>{owned.has(attacker.code) ? "✓ Na sua conta" : "Não está na sua conta"}</span>}
        </div>
      </div>
      {opts.length > 0 && (
        <section className={cx("g-block")}>
          <h3>Artefatos</h3>
          <ArtifactOptions team={[{ code: attacker.code, name: attacker.name }]} arts={data.artifacts} />
        </section>
      )}
      <section className={cx("g-block")}>
        <h3>Times com {attacker.name}</h3>
        <div className={cx("g-counters")}>
          {rows.map(({ d, c }, i) => (
            <div key={i} className={cx(`g-counter vs ${owned.size && haveCount(c.heroes, owned) === 3 ? "can" : ""}`)}>
              <Team team={c.heroes} owned={owned} size={34} />
              <span className={cx("g-vs")}>contra</span>
              <Button className={cx("g-vs-def")} onClick={() => onSelect(d.id)} title="Abrir essa defesa">
                <Team team={d.heroes} size={28} />
              </Button>
              <span className={cx("g-wl")}>
                {fmtInt(c.w)}–{fmtInt(c.l)}
              </span>
              <RateBar rate={c.rate} battles={c.battles} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
