

/** Tamanho mínimo de senha nova: vem do servidor (/api/auth/me, PASSWORD_MIN) e começa no padrão dele. */
export let PASSWORD_MIN = 8;

export const setPasswordMin = (n?: number) => {
  if (n && n > 0) PASSWORD_MIN = n;
};

/** Token de redefinição na URL (?reset=...), se houver. */
export const resetTokenFromUrl = () => new URLSearchParams(window.location.search).get("reset") || "";

/** Tira o ?reset= da barra de endereço (o link é de uso único). */
export function clearResetFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("reset");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

/** Token de confirmação de e-mail na URL (?confirm-email=...), se houver. */
export const confirmEmailTokenFromUrl = () => new URLSearchParams(window.location.search).get("confirm-email") || "";
