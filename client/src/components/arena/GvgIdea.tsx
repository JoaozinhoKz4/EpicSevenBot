import { useMemo, useState } from "react";
import { RateBar, Team } from "../gvg/TeamParts";
import { bestFourth } from "./arenaRank";
import { Button, HeroIcon } from "../../ui";
import { cx, fmtInt, pct } from "./shared";
import { KitTag } from "./AttackParts";

/** Trio de GvG que está dentro da defesa: times que o derrubam e o 4º herói sugerido pelo kit. */
export function GvgIdea({ idea, def, owned, kits, hero, pool, onUse }: any) {
  const [open, setOpen] = useState<any>(null);
  const fourth = useMemo(() => {
    if (!open) return null;
    const c = idea.counters.find((x) => x.key === open);
    return c
      ? bestFourth(
          c.heroes.map((h) => h.code),
          def.heroes,
          pool,
          kits,
          hero,
        )
      : null;
  }, [open, idea, def.heroes, pool, kits, hero]);
  return (
    <div className={cx("g-tip a-idea")}>
      <div className={cx("row")}>
        <span className={cx("small")}>Trio da GvG:</span>
        <Team team={idea.trio.map(hero)} size={28} />
        {idea.left.length > 0 && (
          <span className={cx("small muted a-left")}>
            sobra{" "}
            {idea.left.map((c) => (
              <HeroIcon key={c} code={c} size={22} title={hero(c).name} />
            ))}{" "}
            {idea.left.map((c) => hero(c).name).join(", ")}
          </span>
        )}
        <span className={cx("grow")} />
        {idea.rank ? (
          <span className={cx("chip small")}>
            GvG #{idea.rank} · segura {pct(idea.holdRate)}
          </span>
        ) : (
          <span className={cx("chip small")}>fora do top 50</span>
        )}
      </div>
      {idea.counters.length ? (
        <div className={cx("g-counters a-ideas")}>
          {idea.counters.map((c) => {
            const isOpen = open === c.key;
            return (
              <div key={c.key} className={cx(`g-counter-wrap ${isOpen ? "open" : ""}`)}>
                <Button className={cx("g-counter")} onClick={() => setOpen(isOpen ? null : c.key)} title="Sugerir o 4º herói para a Arena">
                  <Team team={c.heroes} owned={owned} size={30} />
                  <span className={cx("g-wl")}>
                    {fmtInt(c.w)}–{fmtInt(c.l)}
                  </span>
                  <RateBar rate={c.rate} battles={c.battles} />
                  <span className={cx("g-counter-side")}>
                    <span className={cx("g-link small")}>+ 4º herói {isOpen ? "▴" : "▾"}</span>
                  </span>
                </Button>
                {isOpen && (
                  <div className={cx("g-counter-more")}>
                    <p className={cx("muted small g-note")}>
                      4º herói que mais ajuda contra os 4 da defesa, pela leitura dos kits{owned.size ? " (só heróis da sua conta)" : ""}:
                    </p>
                    {fourth?.length ? (
                      <div className={cx("a-fourth")}>
                        {fourth.map((f) => (
                          <Button
                            key={f.code}
                            className={cx("a-fourth-item")}
                            onClick={() => onUse([...c.heroes.map((h) => h.code), f.code])}
                            title="Usar esse time no registro"
                          >
                            <HeroIcon code={f.code} size={30} />
                            <span className={cx("grow")}>{hero(f.code).name}</span>
                            <KitTag kit={f} />
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <p className={cx("muted small")}>Sem kit suficiente para sugerir. Rode o Sync da aba GvG.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className={cx("muted small")}>O E7GW não tem placar para esse trio.</p>
      )}
    </div>
  );
}
