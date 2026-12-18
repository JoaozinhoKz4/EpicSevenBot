// Contratos da API usados pelos dois lados (server e client). Só tipos: nada daqui vai para o build.
// O server declara o retorno dos controllers com estes tipos e o client (client/src/api) lê com eles.
// Ao mudar uma resposta no server, mude aqui: o typecheck dos dois workspaces aponta quem quebrou.

export type Role = "admin" | "user";

/** GET /api/auth/me */
export interface AuthMe {
  user: { name: string; role: Role } | null;
  hasUsers: boolean;
  mailEnabled: boolean;
  passwordMin: number;
}

/** GET /api/auth/account */
export interface AccountInfo {
  name: string;
  email: string | null;
  pendingEmail: string | null;
  mailEnabled: boolean;
  passwordMin: number;
}

/** POST /api/auth/login e /api/auth/register */
export interface AuthResult {
  user: { name: string; role: Role };
}

export interface MetaType {
  key: string;
  pt: string;
  color?: string;
  known?: boolean;
}

/** GET /api/meta: elementos e classes conhecidos, mais os novos que vieram nos dados. */
export interface MetaInfo {
  elements: MetaType[];
  classes: MetaType[];
  catalog: { source: string | null; collected: string | null; newHeroes: string[] };
}

/** Corpo de erro padrão das respostas 4xx/5xx. */
export interface ApiErrorBody {
  error: string;
}
