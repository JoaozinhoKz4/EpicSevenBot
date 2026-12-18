import { useEffect, useRef, useState } from "react";
import { api, revealInPane } from "./constants";
import { GearHeader, GearModal, openGearImport } from "./components/GearImport";
import { ManualGearModal } from "./components/ManualGear";
import Home from "./components/Home";
import HeroPicker from "./components/HeroPicker";
import SelectedHeroes from "./components/SelectedHeroes";
import Results from "./components/Results";
import DraftTab from "./components/draft/DraftTab";
import PriorityTab from "./components/priority/PriorityTab";
import GvgTab from "./components/gvg/GvgTab";
import ArenaTab from "./components/arena/ArenaTab";
import HistoryTab from "./components/history/HistoryTab";
import Login from "./components/history/Login";
import {
  ChangePasswordModal, ConfirmEmail, confirmEmailTokenFromUrl, EmailModal, RecoverPassword, ResetPassword, resetTokenFromUrl, setPasswordMin,
} from "./components/history/Password";
import { SharedBuildPage, sharedBuildFromUrl } from "./components/share/ShareBuild";
import AdminTab from "./components/admin/AdminTab";
import { PauseAnimationsButton } from "./components/SpineStage";
import { SpotlightLayer } from "./components/Spotlight";

const STORAGE_KEY = "e7targets";
const TABS = [
  { key: "priority", label: "Prioridades", icon: "★", hint: "Quais heróis da conta valem equipamento",
    desc: "Separa seus heróis em buildar, menos prioritário e não precisa, pelo uso no RTA e em PVE." },
  { key: "builds", label: "Builds", icon: "⚙", hint: "Montar as builds com o seu gear",
    desc: "Monta as melhores builds com o seu gear, a partir das builds de referência do Samuh." },
  { key: "draft", label: "Draft RTA", icon: "⚔", hint: "Simulador de draft do RTA",
    desc: "Simula o draft do RTA e sugere picks e bans com as estatísticas da temporada." },
  { key: "gvg", label: "GvG", icon: "🛡", hint: "Defesas e ataques da Guerra de Guildas",
    desc: "Mostra as defesas mais comuns da Guerra de Guildas, os times que as derrubam e o que você consegue montar." },
  { key: "arena", label: "Arena", icon: "🏆", hint: "Melhores ataques para cada defesa da Arena",
    desc: "Guarda as defesas de Arena que você enfrenta e ranqueia os ataques pelo Guia de Estratégia do jogo, pelas suas lutas, pela GvG e pelos kits." },
  { key: "history", label: "Histórico", icon: "⏱", hint: "Builds dos seus heróis ao longo do tempo",
    desc: "Guarda cada gear.txt importado com a data e mostra a build de cada herói ao longo do tempo, para voltar builds antigas no jogo." },
];
// Aba só para admins (o backend também bloqueia as rotas para quem não é admin).
const ADMIN_TAB = { key: "admin", label: "Admin", icon: "⚑", hint: "Métricas da plataforma e controle de contas" };
const TAB_KEYS = new Set(["home", ADMIN_TAB.key, ...TABS.map((t) => t.key)]);
const TAB_KEY = "e7tab";

function loadSaved() {
  try {
    // Ícones sempre pelo backend local (alvos salvos antigos tinham endereço externo).
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]").map((t) => ({ ...t, icon: `/api/icon/${t.code}` }));
  } catch {
    return [];
  }
}

function BuildsTab({ gear }: any) {
  const [heroes, setHeroes] = useState([]);
  const [targets, setTargets] = useState(loadSaved);
  const [options, setOptions] = useState({ minEnhance: 15, forceSets: true, top: 5, reforge: false, rankBy: "" });
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [adding, setAdding] = useState(0);
  const [error, setError] = useState("");
  const resultsPane = useRef(null);

  useEffect(() => {
    api("/api/heroes").then(setHeroes).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targets));
    } catch { /* armazenamento indisponível */ }
  }, [targets]);

  const owned = new Set(gear?.owned || []);

  async function addHero(code) {
    if (targets.some((t) => t.code === code)) return;
    setAdding((n) => n + 1);
    try {
      const t = await api(`/api/target/${encodeURIComponent(code)}`);
      setTargets((ts) => (ts.some((x) => x.code === code) ? ts : [...ts, t]));
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding((n) => n - 1);
    }
  }

  async function run() {
    setRunning(true);
    setError("");
    try {
      const r = await api("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targets, options }),
      });
      setResults(r.results);
      // Resultados têm painel próprio: volta ao topo dele (no modo estreito, leva a página até eles).
      setTimeout(() => {
        const pane = resultsPane.current;
        if (!pane) return;
        if (pane.scrollHeight > pane.clientHeight) pane.scrollTo({ top: 0, behavior: "smooth" });
        else revealInPane(pane, { align: "start" });
      }, 50);
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <p className="sub tab-sub">Envie seu gear, escolha os heróis e gere builds a partir das builds de referência do Samuh.</p>
      <main className="builds">
        <div className="b-left">
        <section className="b-heroes pane">
          <h2><span className="n">1</span>Heróis para buildar</h2>
          <HeroPicker heroes={heroes} owned={owned} selected={new Set(targets.map((t) => t.code))} onAdd={addHero} />
          <SelectedHeroes targets={targets} setTargets={setTargets} owned={owned} />
        </section>

        <section className="b-options">
          <h2><span className="n">2</span>Opções</h2>
          <div className="row">
            <label>
              Itens a partir de{" "}
              <select value={options.minEnhance} onChange={(e) => setOptions({ ...options, minEnhance: +e.target.value })}>
                <option value={15}>+15</option>
                <option value={12}>+12</option>
                <option value={0}>qualquer</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={options.forceSets} onChange={(e) => setOptions({ ...options, forceSets: e.target.checked })} />{" "}
              Usar os sets da referência
            </label>
            <label title="Considera as peças lv85 +15 como se já estivessem reforjadas (lv90) e mostra quais reforjar.">
              <input type="checkbox" checked={options.reforge} onChange={(e) => setOptions({ ...options, reforge: e.target.checked })} />{" "}
              Considerar reforja (lv85 → 90)
            </label>
            <label title="Ordena as builds pelo dano médio da skill (com a chance de crítico), contra um alvo com 1500 de defesa.">
              Ordenar por{" "}
              <select value={options.rankBy} onChange={(e) => setOptions({ ...options, rankBy: e.target.value })}>
                <option value="">atributos (referência)</option>
                <option value="S1">dano da S1</option>
                <option value="S2">dano da S2</option>
                <option value="S3">dano da S3</option>
              </select>
            </label>
            <label>
              Builds por herói{" "}
              <select value={options.top} onChange={(e) => setOptions({ ...options, top: +e.target.value })}>
                {[3, 5, 10].map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <span className="grow" />
            <button className="primary" disabled={running || adding > 0 || !targets.length || !gear?.total} onClick={run}>
              {running ? "Calculando..." : "Gerar builds"}
            </button>
          </div>
          {!gear?.total && (
            <p className="muted small">
              Importe o gear.txt para liberar o botão.{" "}
              <button className="linkish" onClick={openGearImport}>Importar agora</button>
            </p>
          )}
          {gear?.total > 0 && !targets.length && <p className="muted small">Adicione pelo menos um herói.</p>}
          {running && <p className="muted small"><span className="spinner" /> Calculando {targets.length} herói(s)...</p>}
          {error && <p className="err">{error}</p>}
        </section>
        </div>

        <div className="b-right pane" ref={resultsPane}>
          {results ? (
            <Results results={results} />
          ) : (
            <section className="b-empty">
              <h2><span className="n">3</span>Builds geradas</h2>
              <p className="muted small">
                {running ? <><span className="spinner" /> Calculando...</> : "Escolha os heróis, ajuste as opções e clique em “Gerar builds”. As builds aparecem aqui."}
              </p>
            </section>
          )}
        </div>
      </main>
    </>
  );
}

function loadTab() {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return TAB_KEYS.has(t) ? t : "home";
  } catch {
    return "home";
  }
}

/** Login local: sem conta logada, mostra a tela de entrada antes do app. */
export default function App() {
  const [auth, setAuth] = useState(null); // { user, hasUsers }
  useEffect(() => {
    api("/api/auth/me").then((r) => { setPasswordMin(r.passwordMin); setAuth(r); }).catch(() => setAuth({ user: null, hasUsers: true, offline: true }));
  }, []);
  const [resetToken, setResetToken] = useState(resetTokenFromUrl);
  const [recover, setRecover] = useState<string | null>(null); // nome digitado ao abrir "Esqueci minha senha"
  const [confirmToken, setConfirmToken] = useState(confirmEmailTokenFromUrl);
  const [sharedBuild, setSharedBuild] = useState(sharedBuildFromUrl);
  // Build compartilhada (/?build=): abre sem login, antes de qualquer outra tela.
  if (sharedBuild) return <SharedBuildPage id={sharedBuild} onClose={() => setSharedBuild("")} />;
  if (confirmToken) return <ConfirmEmail token={confirmToken} onDone={() => setConfirmToken("")} />;
  if (resetToken) {
    return (
      <ResetPassword
        token={resetToken}
        onDone={(user) => { setResetToken(""); setAuth({ user, hasUsers: true }); }}
        onCancel={() => setResetToken("")}
      />
    );
  }
  if (!auth) return <div className="app login-wait"><span className="spinner" /></div>;
  if (!auth.user && !auth.offline && recover != null) {
    return <RecoverPassword initialName={recover} mailEnabled={!!auth.mailEnabled} onToken={(token) => { setRecover(null); setResetToken(token); }} onCancel={() => setRecover(null)} />;
  }
  if (!auth.user && !auth.offline) {
    return <Login hasUsers={auth.hasUsers} onDone={(user) => setAuth({ user, hasUsers: true })} onForgot={(name: string) => setRecover(name || "")} />;
  }
  return (
    <MainApp
      user={auth.user}
      onLogout={async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => {});
        setAuth({ ...auth, user: null, hasUsers: true });
      }}
    />
  );
}

function UserChip({ user, onLogout }: any) {
  const [pwOpen, setPwOpen] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  if (!user) return null;
  return (
    <span className="user-chip" title={`Conectado como ${user.name}`}>
      <span className="user-ava" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
      <b>{user.name}</b>
      <button className="linkish" onClick={() => setPwOpen(true)} title="Trocar a senha da conta">Senha</button>
      <button className="linkish" onClick={() => setMailOpen(true)} title="E-mail para recuperar a senha">E-mail</button>
      <button className="linkish" onClick={onLogout}>Sair</button>
      {pwOpen && <ChangePasswordModal onClose={() => setPwOpen(false)} />}
      {mailOpen && <EmailModal onClose={() => setMailOpen(false)} />}
    </span>
  );
}

function MainApp({ user, onLogout }: any) {
  const isAdmin = user?.role === "admin";
  const [tab, setTab] = useState(() => {
    const t = loadTab();
    return t === "admin" && !isAdmin ? "home" : t;
  });
  const navTabs = isAdmin ? [...TABS, ADMIN_TAB] : TABS;
  const [gear, setGear] = useState(null);
  const [gearLoaded, setGearLoaded] = useState(false);

  useEffect(() => {
    api("/api/gear").then(setGear).catch(() => {}).finally(() => setGearLoaded(true));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TAB_KEY, tab);
    } catch { /* armazenamento indisponível */ }
  }, [tab]);

  return (
    <div className="app">
      <header>
        <h1 className="brand">
          <button className="brand-btn" onClick={() => setTab("home")} title="Página inicial">
            <span className="brand-mark" aria-hidden="true">◆</span>Planejador E7
          </button>
        </h1>
        {/* Ordem do planejamento: o que buildar, como buildar, como usar no RTA e na Guerra de Guildas. */}
        <nav className="tabs">
          {navTabs.map((t) => (
            <button key={t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)} title={t.hint}>
              <span className="tab-ico" aria-hidden="true">{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>
        <span className="grow" />
        <GearHeader gear={gear} loaded={gearLoaded} />
        <PauseAnimationsButton />
        <UserChip user={user} onLogout={onLogout} />
      </header>
      {/* As abas ficam montadas para não perder o que foi feito ao trocar. */}
      {/* Cada aba é uma "view" com a altura da janela e o próprio scroll: trocar de aba não mexe
          na posição das outras. Em telas largas, os painéis internos (.pane) rolam sozinhos. */}
      {tab === "home" && <div className="view"><Home tabs={TABS} gear={gear} loaded={gearLoaded} onGo={setTab} /></div>}
      <div className="view fit" hidden={tab !== "builds"}><BuildsTab gear={gear} /></div>
      <div className="view fit" hidden={tab !== "draft"}><DraftTab owned={gear?.owned || []} built={gear?.built || []} /></div>
      <div className="view fit" hidden={tab !== "priority"}><PriorityTab active={tab === "priority"} gear={gear} /></div>
      <div className="view fit" hidden={tab !== "gvg"}><GvgTab gear={gear} /></div>
      <div className="view fit" hidden={tab !== "arena"}><ArenaTab gear={gear} /></div>
      <div className="view fit" hidden={tab !== "history"}><HistoryTab active={tab === "history"} gear={gear} onGear={setGear} /></div>
      {isAdmin && <div className="view" hidden={tab !== "admin"}><AdminTab active={tab === "admin"} user={user} /></div>}
      <SpotlightLayer />
      <GearModal gear={gear} loaded={gearLoaded} tab={tab} onLoaded={setGear} />
      <ManualGearModal onSaved={(g) => g && setGear(g)} />
    </div>
  );
}
