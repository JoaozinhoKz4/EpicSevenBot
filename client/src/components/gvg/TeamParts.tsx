import { useMemo, useState } from "react";
import { ArtifactIcon, Button, HeroIcon, Input, ProgressBar, bindStyles } from "../../ui";
import { LOW_SAMPLE, haveCount, pct, plural } from "./shared";
import styles from "./gvg.module.css";

const cx = bindStyles(styles);

/** Chip de artefato. `opt` vem de data.artifacts[código do herói]. */
export function ArtChip({ opt, level, compact }: any) {
  if (!opt) return null;
  const why = [
    opt.gvg ? `${opt.gvg} solução(ões) de GvG no E7GW` : null,
    opt.samuh ? `${opt.samuh} build(s) do Samuh` : null,
    opt.mine ? "o seu (editor de bônus)" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <span
      className={cx(`g-art ${compact ? "compact" : ""} ${opt.mine ? "mine" : ""}`)}
      title={`${opt.name}${opt.pt ? ` (${opt.pt})` : ""}${why ? `\n${why}` : ""}`}
    >
      <ArtifactIcon code={opt.code} size={compact ? 16 : 18} />
      <span className={cx("g-art-name")}>{opt.name}</span>
      {level != null && <span className={cx("g-art-lv")}>+{level}</span>}
    </span>
  );
}

/** Três heróis em linha. Com `owned`, apaga quem não está na conta; com `arts`, mostra o artefato sugerido. */
export function Team({ team, owned, size = 34, names = false, arts = null, chosen = null }: any) {
  const hasGear = owned && owned.size > 0;
  return (
    <span className={cx(`g-team ${names ? "named" : ""}`)}>
      {team.map((h, i) => {
        const missing = hasGear && h.code && !owned.has(h.code);
        const opts = arts?.[h.code] || [];
        const pick = chosen?.[h.code]
          ? opts.find((o) => o.name === chosen[h.code]) || { name: chosen[h.code], code: null, gvg: 0, samuh: 0 }
          : opts[0];
        return (
          <span key={`${h.name}-${i}`} className={cx(`g-hero ${missing ? "missing" : ""}`)}>
            <HeroIcon code={h.code} size={size} dim={missing} title={`${h.name}${missing ? " (não está na sua conta)" : ""}`} />
            {names && <span className={cx("g-hero-name")}>{h.name}</span>}
            {arts && pick && <ArtChip opt={pick} compact />}
          </span>
        );
      })}
    </span>
  );
}

export function Have({ team, owned }: any) {
  if (!owned.size) return null;
  const n = haveCount(team, owned);
  return (
    <span className={cx(`g-have ${n === 3 ? "full" : n === 2 ? "two" : ""}`)} title="Heróis desse time que estão na sua conta">
      {n}/3
    </span>
  );
}

export function RateBar({ rate, battles }: any) {
  const low = battles < LOW_SAMPLE;
  const cls = rate >= 0.95 ? "good" : rate >= 0.85 ? "mid" : "bad";
  return (
    <span
      className={cx(`g-rate ${low ? "lowsample" : ""}`)}
      title={low ? "Pouca amostra: confira antes de confiar" : `${pct(rate, 2)} de vitória`}
    >
      <ProgressBar className={cx("g-rate-track")} tone={cls} striped={low} value={rate * 100} minVisible={3} label="Taxa de vitória" />
      <span className={cx("g-rate-n")}>{pct(rate)}</span>
    </span>
  );
}

/** Seletor de até 3 heróis, com sugestões por nome. */
export function HeroFilter({ heroes, value, onChange, max = 3, placeholder }: any) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const byCode = useMemo(() => new Map<string, any>(heroes.map((h) => [h.code, h])), [heroes]);
  const sugg = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return heroes
      .filter((h) => !value.includes(h.code) && h.name.toLowerCase().includes(s))
      .sort(
        (a, b) => b.inGvg - a.inGvg || a.name.toLowerCase().indexOf(s) - b.name.toLowerCase().indexOf(s) || a.name.localeCompare(b.name),
      )
      .slice(0, 8);
  }, [heroes, q, value]);
  const add = (code) => {
    if (value.length >= max) return;
    onChange([...value, code]);
    setQ("");
  };
  return (
    <div className={cx("g-filter")}>
      <div className={cx("g-filter-box")}>
        {value.map((c) => (
          <span key={c} className={cx("g-pick")}>
            <HeroIcon code={c} size={22} />
            {byCode.get(c)?.name || c}
            <Button className={cx("g-x")} onClick={() => onChange(value.filter((x) => x !== c))} title="Tirar">
              ×
            </Button>
          </span>
        ))}
        {value.length < max && (
          <Input
            className={cx("grow")}
            value={q}
            placeholder={value.length ? "Mais um herói..." : placeholder}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && sugg[0]) add(sugg[0].code);
              if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
            }}
          />
        )}
      </div>
      {open && sugg.length > 0 && (
        <div className={cx("g-sugg")}>
          {sugg.map((h) => (
            <Button key={h.code} onMouseDown={(e) => e.preventDefault()} onClick={() => add(h.code)}>
              <HeroIcon code={h.code} size={24} /> <span className={cx("grow")}>{h.name}</span>
              {h.inGvg > 0 && <span className={cx("muted small")}>{plural(h.inGvg, "defesa", "defesas")}</span>}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
