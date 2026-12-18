export const PERIODS = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
  { days: 0, label: "Tudo" },
];

export const LISTS = [
  {
    key: "uses",
    title: "Mais usados",
    hint: "Soma de builds geradas, picks em drafts concluídos, ataques (Arena e GvG) e defesas de GvG registrados.",
  },
  { key: "pick", title: "Mais pickados", hint: "Heróis do seu lado em drafts concluídos no simulador de RTA." },
  { key: "build", title: "Mais buildados", hint: "Builds geradas no otimizador da aba Builds." },
  { key: "accountsBuilt", title: "Mais montados nas contas", hint: "Contas em que o herói tem 4 ou mais peças no gear atual." },
];

export const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
