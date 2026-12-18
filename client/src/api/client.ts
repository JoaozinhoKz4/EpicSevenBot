// Cliente HTTP do app: todas as chamadas para /api passam por aqui.
// Ele monta o JSON, lê a resposta e transforma qualquer falha num ApiError com a mensagem do servidor,
// assim as telas só tratam `e.message` (e `e.status` quando precisam).

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const STALE_SERVER = "O servidor do bot está desatualizado. Feche a janela antiga do bot e rode o iniciar.bat de novo.";

/** Respostas ainda sem tipo próprio em shared/api.d.ts. Os tipos entram conforme as telas são quebradas. */
export type Json = any;

async function request<T = Json>(method: string, path: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { ...init, method });
  } catch {
    throw new ApiError("Sem conexão com o servidor do bot.", 0);
  }
  const body = await r.json().catch(() => ({}));
  // A interface é nova mas o servidor que respondeu é de uma versão antiga.
  if (r.status === 404 && path.startsWith("/api/") && !body?.error) throw new ApiError(STALE_SERVER, 404);
  if (!r.ok) throw new ApiError(body?.error || r.statusText || `Erro ${r.status}`, r.status);
  return body as T;
}

const jsonInit = (body: unknown): RequestInit =>
  body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };

/** Monta "?a=1&b=2" ignorando valores vazios. */
export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Trecho de caminho seguro: `/api/extras/${seg(code)}`. */
export const seg = (v: string | number) => encodeURIComponent(String(v));

export const http = {
  get: <T = Json>(path: string) => request<T>("GET", path),
  post: <T = Json>(path: string, body?: unknown) => request<T>("POST", path, jsonInit(body)),
  put: <T = Json>(path: string, body?: unknown) => request<T>("PUT", path, jsonInit(body)),
  patch: <T = Json>(path: string, body?: unknown) => request<T>("PATCH", path, jsonInit(body)),
  del: <T = Json>(path: string) => request<T>("DELETE", path),
  /** Envia um arquivo cru (gear.txt) com o nome e cabeçalhos extras. */
  upload: async <T = Json>(path: string, file: File, headers: Record<string, string> = {}) =>
    request<T>("POST", path, {
      body: await file.arrayBuffer(),
      headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name), ...headers },
    }),
};
