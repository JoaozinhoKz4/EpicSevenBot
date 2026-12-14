// Página inicial: atalhos para as abas e o estado do gear.
import { openGearImport } from "./GearImport";

export default function Home({ tabs, gear, loaded, onGo }: any) {
  const has = gear?.total > 0;
  return (
    <main className="home">
      <section className="home-hero">
        <h2 className="home-title">Planeje a sua conta de Epic Seven</h2>
        <p className="muted">
          Descubra quais heróis valem equipamento, monte as builds com o seu gear, treine o draft do RTA e planeje a Guerra de Guildas.
        </p>
        <div className={`home-gear ${has ? "ok" : ""}`}>
          {has ? (
            <>
              <span>✓ Gear carregado: <b>{gear.file}</b> · {gear.total} itens · {gear.owned?.length || 0} heróis</span>
              <button onClick={openGearImport}>Trocar arquivo</button>
            </>
          ) : (
            <>
              <span>{loaded ? "Comece importando o gear.txt do Fribbels." : "Verificando o gear salvo..."}</span>
              <button className="primary" onClick={openGearImport}>Importar gear.txt</button>
            </>
          )}
        </div>
      </section>

      <div className="home-cards">
        {tabs.map((t, i) => (
          <button key={t.key} className="home-card" onClick={() => onGo(t.key)} style={{ animationDelay: `${i * 70}ms` }}>
            <span className="home-card-ico" aria-hidden="true">{t.icon}</span>
            <span className="home-card-step muted small">Passo {i + 1}</span>
            <span className="home-card-title">{t.label}</span>
            <span className="home-card-desc muted">{t.desc}</span>
            <span className="home-card-go">Abrir →</span>
          </button>
        ))}
      </div>
    </main>
  );
}
