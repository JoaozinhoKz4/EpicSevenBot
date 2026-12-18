import { bindStyles } from "./ui";
import styles from "./App.module.css";

export const cx = bindStyles(styles);

export const TABS = [
  {
    key: "priority",
    label: "Prioridades",
    icon: "★",
    hint: "Quais heróis da conta valem equipamento",
    desc: "Separa seus heróis em buildar, menos prioritário e não precisa, pelo uso no RTA e em PVE.",
  },
  {
    key: "builds",
    label: "Builds",
    icon: "⚙",
    hint: "Montar as builds com o seu gear",
    desc: "Monta as melhores builds com o seu gear, a partir das builds de referência do Samuh.",
  },
  {
    key: "draft",
    label: "Draft RTA",
    icon: "⚔",
    hint: "Simulador de draft do RTA",
    desc: "Simula o draft do RTA e sugere picks e bans com as estatísticas da temporada.",
  },
  {
    key: "gvg",
    label: "GvG",
    icon: "🛡",
    hint: "Defesas e ataques da Guerra de Guildas",
    desc: "Mostra as defesas mais comuns da Guerra de Guildas, os times que as derrubam e o que você consegue montar.",
  },
  {
    key: "arena",
    label: "Arena",
    icon: "🏆",
    hint: "Melhores ataques para cada defesa da Arena",
    desc: "Guarda as defesas de Arena que você enfrenta e ranqueia os ataques pelo Guia de Estratégia do jogo, pelas suas lutas, pela GvG e pelos kits.",
  },
  {
    key: "history",
    label: "Histórico",
    icon: "⏱",
    hint: "Builds dos seus heróis ao longo do tempo",
    desc: "Guarda cada gear.txt importado com a data e mostra a build de cada herói ao longo do tempo, para voltar builds antigas no jogo.",
  },
];

// Aba só para admins (o backend também bloqueia as rotas para quem não é admin).
export const ADMIN_TAB = { key: "admin", label: "Admin", icon: "⚑", hint: "Métricas da plataforma e controle de contas" };

export const TAB_KEYS = new Set(["home", ADMIN_TAB.key, ...TABS.map((t) => t.key)]);

export const TAB_KEY = "e7tab";

export function loadTab() {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return t && TAB_KEYS.has(t) ? t : "home";
  } catch {
    return "home";
  }
}
