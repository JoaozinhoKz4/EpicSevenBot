import { useEffect, useState } from "react";
import { GearHeader, GearModal } from "./components/GearImport";
import { ManualGearModal } from "./components/ManualGear";
import Home from "./components/Home";
import DraftTab from "./components/draft/DraftTab";
import PriorityTab from "./components/priority/PriorityTab";
import GvgTab from "./components/gvg/GvgTab";
import ArenaTab from "./components/arena/ArenaTab";
import HistoryTab from "./components/history/HistoryTab";
import { ChangePasswordModal, EmailModal } from "./components/history/Password";
import { Button, Menu, MenuItem, MenuLabel, MenuSeparator } from "./ui";
import AdminTab from "./components/admin/AdminTab";
import { PauseAnimationsButton } from "./components/SpineStage";
import { SpotlightLayer } from "./components/Spotlight";
import { gearApi } from "./api";
import { ADMIN_TAB, TABS, TAB_KEY, cx, loadTab } from "./appShell";
import { BuildsTab } from "./BuildsTab";

/** Nome da conta no cabeçalho: ao clicar abre o menu com senha, e-mail de recuperação e sair. */
export function UserChip({ user, onLogout }: any) {
  const [pwOpen, setPwOpen] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  if (!user) return null;
  return (
    <>
      <Menu
        label="Menu da conta"
        trigger={
          <button type="button" className={cx("user-chip")} title={`Conectado como ${user.name}`}>
            <span className={cx("user-ava")} aria-hidden="true">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <b>{user.name}</b>
            <span className={cx("user-caret")} aria-hidden="true">
              ▾
            </span>
          </button>
        }
      >
        <MenuLabel>
          Conectado como <b>{user.name}</b>
          {user.role === "admin" && " · admin"}
        </MenuLabel>
        <MenuSeparator />
        <MenuItem icon="🔑" hint="Pede a senha atual" onSelect={() => setPwOpen(true)}>
          Trocar senha
        </MenuItem>
        <MenuItem icon="✉" hint="Para recuperar a senha se esquecer" onSelect={() => setMailOpen(true)}>
          E-mail de recuperação
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon="⎋" tone="danger" onSelect={onLogout}>
          Sair
        </MenuItem>
      </Menu>
      {pwOpen && <ChangePasswordModal onClose={() => setPwOpen(false)} />}
      {mailOpen && <EmailModal onClose={() => setMailOpen(false)} />}
    </>
  );
}

export function MainApp({ user, onLogout }: any) {
  const isAdmin = user?.role === "admin";
  const [tab, setTab] = useState(() => {
    const t = loadTab();
    return t === "admin" && !isAdmin ? "home" : t;
  });
  const navTabs = isAdmin ? [...TABS, ADMIN_TAB] : TABS;
  const [gear, setGear] = useState<any>(null);
  const [gearLoaded, setGearLoaded] = useState(false);

  useEffect(() => {
    gearApi
      .current()
      .then(setGear)
      .catch(() => {})
      .finally(() => setGearLoaded(true));
  }, []);

  useEffect(() => {
    try {
      if (tab) localStorage.setItem(TAB_KEY, tab);
    } catch {
      /* armazenamento indisponível */
    }
  }, [tab]);

  return (
    <div className={cx("app")}>
      <header>
        <h1 className={cx("brand")}>
          <Button className={cx("brand-btn")} onClick={() => setTab("home")} title="Página inicial">
            <span className={cx("brand-mark")} aria-hidden="true">
              ◆
            </span>
            Planejador E7
          </Button>
        </h1>
        {/* Ordem do planejamento: o que buildar, como buildar, como usar no RTA e na Guerra de Guildas. */}
        <nav className={cx("tabs")}>
          {navTabs.map((t) => (
            <Button key={t.key} className={cx(tab === t.key ? "on" : "")} onClick={() => setTab(t.key)} title={t.hint}>
              <span className={cx("tab-ico")} aria-hidden="true">
                {t.icon}
              </span>
              {t.label}
            </Button>
          ))}
        </nav>
        <span className={cx("grow")} />
        <GearHeader gear={gear} loaded={gearLoaded} />
        <PauseAnimationsButton />
        <UserChip user={user} onLogout={onLogout} />
      </header>
      {/* As abas ficam montadas para não perder o que foi feito ao trocar. */}
      {/* Cada aba é uma "view" com a altura da janela e o próprio scroll: trocar de aba não mexe
          na posição das outras. Em telas largas, os painéis internos (.pane) rolam sozinhos. */}
      {tab === "home" && (
        <div className={cx("view")}>
          <Home tabs={TABS} gear={gear} loaded={gearLoaded} onGo={setTab} />
        </div>
      )}
      <div className={cx("view fit")} hidden={tab !== "builds"}>
        <BuildsTab gear={gear} />
      </div>
      <div className={cx("view fit")} hidden={tab !== "draft"}>
        <DraftTab owned={gear?.owned || []} built={gear?.built || []} />
      </div>
      <div className={cx("view fit")} hidden={tab !== "priority"}>
        <PriorityTab active={tab === "priority"} gear={gear} />
      </div>
      <div className={cx("view fit")} hidden={tab !== "gvg"}>
        <GvgTab gear={gear} />
      </div>
      <div className={cx("view fit")} hidden={tab !== "arena"}>
        <ArenaTab gear={gear} />
      </div>
      <div className={cx("view fit")} hidden={tab !== "history"}>
        <HistoryTab active={tab === "history"} gear={gear} onGear={setGear} />
      </div>
      {isAdmin && (
        <div className={cx("view")} hidden={tab !== "admin"}>
          <AdminTab active={tab === "admin"} user={user} />
        </div>
      )}
      <SpotlightLayer />
      <GearModal gear={gear} loaded={gearLoaded} tab={tab} onLoaded={setGear} />
      <ManualGearModal onSaved={(g) => g && setGear(g)} />
    </div>
  );
}
