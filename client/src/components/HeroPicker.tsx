import { useMemo, useState } from "react";

const MAX_SHOWN = 48;

export default function HeroPicker({ heroes, owned, selected, onAdd }: any) {
  const [q, setQ] = useState("");
  const [onlyOwned, setOnlyOwned] = useState(true);
  const [onlyRef, setOnlyRef] = useState(true);
  const hasOwned = owned.size > 0;

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return heroes
      .filter((h) => !query || h.name.toLowerCase().includes(query))
      .filter((h) => !onlyRef || h.hasRef)
      .filter((h) => !hasOwned || !onlyOwned || owned.has(h.code))
      .sort((a, b) => (owned.has(b.code) - owned.has(a.code)) || (b.hasRef - a.hasRef) || a.name.localeCompare(b.name));
  }, [heroes, q, onlyOwned, onlyRef, owned, hasOwned]);

  return (
    <div className="picker">
      <div className="row">
        <input className="grow" placeholder="Buscar herói (nome em inglês)" value={q} onChange={(e) => setQ(e.target.value)} />
        {hasOwned && (
          <label><input type="checkbox" checked={onlyOwned} onChange={(e) => setOnlyOwned(e.target.checked)} /> Só da minha conta</label>
        )}
        <label><input type="checkbox" checked={onlyRef} onChange={(e) => setOnlyRef(e.target.checked)} /> Só com build do Samuh</label>
      </div>
      <div className="hero-grid">
        {list.slice(0, MAX_SHOWN).map((h) => {
          const isSel = selected.has(h.code);
          return (
            <button key={h.code} className={`hero-tile ${isSel ? "sel" : ""}`} disabled={isSel} onClick={() => onAdd(h.code)} title={isSel ? "Já selecionado" : "Adicionar"}>
              {h.icon ? <img src={h.icon} alt="" loading="lazy" /> : <span className="noicon">?</span>}
              <span className="tile-name">{h.name}</span>
              <span className="tile-tags">
                {owned.has(h.code) && <span title="Na sua conta">✓</span>}
                {h.hasRef && <span title="Tem build do Samuh">★</span>}
                {h.isNew && <span className="new-tag" title="Herói novo (lançamento recente)">novo</span>}
                {h.noData && <span className="nodata-tag" title="Ainda sem status base (Fribbels e E7GW). O bot busca de novo sozinho todo dia; até lá não dá para montar build.">sem dados</span>}
                {h.baseFrom === "e7gw" && <span className="nodata-tag soft" title="Status base do E7GW: o Fribbels ainda não tem este herói. Pode mudar quando ele incluir.">E7GW</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="muted small">
        {list.length > MAX_SHOWN ? `Mostrando ${MAX_SHOWN} de ${list.length}. Use a busca para achar os outros. ` : `${list.length} herói(s). `}
        Clique para adicionar. ✓ = na sua conta · ★ = tem build do Samuh.
      </p>
    </div>
  );
}
