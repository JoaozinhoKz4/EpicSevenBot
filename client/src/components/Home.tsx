// Página inicial: atalhos para as abas e o estado do gear.
import { openGearImport } from "./GearImport";
import styles from "./Home.module.css";
import { Button, bindStyles } from "../ui";

const cx = bindStyles(styles);

export default function Home({ tabs, gear, loaded, onGo }: any) {
  const has = gear?.total > 0;
  return (
    <main className={cx("home")}>
      <section className={cx("home-hero")}>
        <h2 className={cx("home-title")}>Planeje a sua conta de Epic Seven</h2>
        <p className={cx("muted")}>
          Descubra quais heróis valem equipamento, monte as builds com o seu gear, treine o draft do RTA e planeje a Guerra de Guildas.
        </p>
        <div className={cx(`home-gear ${has ? "ok" : ""}`)}>
          {has ? (
            <>
              <span>
                ✓ Gear carregado: <b>{gear.file}</b> · {gear.total} itens · {gear.owned?.length || 0} heróis
              </span>
              <Button onClick={openGearImport}>Trocar arquivo</Button>
            </>
          ) : (
            <>
              <span>{loaded ? "Comece importando o gear.txt do Fribbels." : "Verificando o gear salvo..."}</span>
              <Button variant="primary" onClick={openGearImport}>
                Importar gear.txt
              </Button>
            </>
          )}
        </div>
      </section>

      <div className={cx("home-cards")}>
        {tabs.map((t, i) => (
          <Button key={t.key} className={cx("home-card")} onClick={() => onGo(t.key)}>
            <span className={cx("home-card-ico")} aria-hidden="true">
              {t.icon}
            </span>
            <span className={cx("home-card-step muted small")}>Passo {i + 1}</span>
            <span className={cx("home-card-title")}>{t.label}</span>
            <span className={cx("home-card-desc muted")}>{t.desc}</span>
            <span className={cx("home-card-go")}>Abrir →</span>
          </Button>
        ))}
      </div>
    </main>
  );
}
