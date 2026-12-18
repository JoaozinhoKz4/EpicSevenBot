// Senha e e-mail: tela do link de redefinição (?reset=TOKEN), "Esqueci minha senha" (por e-mail ou pelas
// perguntas sobre o gear da conta), confirmação de e-mail (?confirm-email=TOKEN) e as janelas "Trocar senha"
// e "E-mail" para quem está logado.
import { useEffect, useState } from "react";
import { api, fmt, SET_PT, SLOT_PT, STAT_PT } from "../../constants";

const post = (path: string, body: any) =>
  api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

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

/** Tela aberta pelo link de redefinição: confere o link, pede a nova senha e já entra na conta. */
export function ResetPassword({ token, onDone, onCancel }: { token: string; onDone: (user: any) => void; onCancel: () => void }) {
  const [info, setInfo] = useState<{ name: string; expiresAt: number } | null>(null);
  const [checkError, setCheckError] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    post("/api/auth/reset/check", { token }).then(setInfo).catch((e) => setCheckError(e.message));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== password2) return setError("As senhas não são iguais.");
    setBusy(true);
    try {
      const r = await post("/api/auth/reset", { token, password });
      clearResetFromUrl();
      onDone(r.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand"><span className="brand-mark" aria-hidden="true">◆</span>Planejador E7</div>
        <h2 className="login-title">Redefinir senha</h2>
        {!info && !checkError && <p className="muted small"><span className="spinner" /> Conferindo o link...</p>}
        {checkError && <p className="err">{checkError}</p>}
        {info && (
          <>
            <p className="muted small login-sub">
              Conta <b>{info.name}</b>. Escolha a nova senha; ao salvar, as sessões abertas em outros aparelhos são encerradas
              e você já entra. O link vale até {new Date(info.expiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} e só funciona uma vez.
            </p>
            <label className="login-field">
              <span>Nova senha</span>
              <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={PASSWORD_MIN} required />
            </label>
            <label className="login-field">
              <span>Repita a nova senha</span>
              <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
            </label>
            {error && <p className="err">{error}</p>}
            <button className="primary login-go" disabled={busy || password.length < PASSWORD_MIN}>
              {busy ? <><span className="spinner" /> Aguarde...</> : "Salvar senha e entrar"}
            </button>
          </>
        )}
        <p className="muted small login-foot">
          <button type="button" className="linkish" onClick={() => { clearResetFromUrl(); onCancel(); }}>Voltar para a entrada</button>
        </p>
      </form>
    </div>
  );
}

/** Janela "Trocar senha" (logado): pede a senha atual e a nova. */
export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | number>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== password2) return setError("As senhas novas não são iguais.");
    setBusy(true);
    try {
      const r = await post("/api/auth/password", { current, password });
      setDone(r.otherSessionsClosed || 0);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal-card pw-card" onSubmit={submit}>
        <div className="modal-head">
          <h2>Trocar senha</h2>
          <button type="button" className="icon" onClick={onClose} title="Fechar">✕</button>
        </div>
        {done != null ? (
          <>
            <p className="modal-ok">Senha trocada.</p>
            <p className="muted small">{done ? `${done} sessão(ões) em outros aparelhos foram encerradas.` : "Nenhuma outra sessão estava aberta."}</p>
            <div className="modal-foot"><button type="button" className="primary" onClick={onClose}>Fechar</button></div>
          </>
        ) : (
          <>
            <label className="login-field">
              <span>Senha atual</span>
              <input type="password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
            </label>
            <label className="login-field">
              <span>Nova senha</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={PASSWORD_MIN} required />
            </label>
            <label className="login-field">
              <span>Repita a nova senha</span>
              <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" required />
            </label>
            {error && <p className="err">{error}</p>}
            <p className="muted small">As sessões abertas em outros aparelhos serão encerradas.</p>
            <div className="modal-foot">
              <button className="primary" disabled={busy || !current || password.length < PASSWORD_MIN}>{busy ? "Salvando..." : "Salvar"}</button>
              <button type="button" onClick={onClose}>Cancelar</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

/** Uma alternativa: a peça com set, principal e subs, como aparece no jogo. */
function GearOption({ o }: { o: any }) {
  return (
    <span className="rc-opt-body">
      <b>{SET_PT[o.set] || o.set}</b> · {STAT_PT[o.main.type] || o.main.type} {fmt(o.main.type, o.main.value)}
      {o.enhance ? <span className="muted"> (+{o.enhance})</span> : null}
      <span className="muted small rc-subs">
        {Object.entries(o.subs || {}).map(([k, v]) => `${STAT_PT[k] || k} ${fmt(k, v)}`).join(" · ") || "sem subs"}
      </span>
    </span>
  );
}

/**
 * Esqueci minha senha (sem e-mail): a pessoa informa a conta e responde qual peça está equipada em alguns
 * heróis, segundo o último gear.txt importado. Acertando tudo, segue para a tela de nova senha.
 */
export function RecoverPassword({ initialName = "", mailEnabled = false, onToken, onCancel }: {
  initialName?: string; mailEnabled?: boolean; onToken: (token: string) => void; onCancel: () => void;
}) {
  // Com e-mail configurado no servidor, o padrão é o e-mail; as perguntas do gear continuam como alternativa.
  const [mode, setMode] = useState<"email" | "gear">(mailEnabled ? "email" : "gear");
  const [sent, setSent] = useState("");
  const [name, setName] = useState(initialName);
  const [quiz, setQuiz] = useState<any>(null);
  const [picks, setPicks] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      const q = await post("/api/auth/recover/start", { name });
      setQuiz(q);
      setPicks(q.questions.map(() => -1));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  /** Pede o link por e-mail. A resposta é sempre a mesma, exista a conta ou não. */
  async function byEmail(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await post("/api/auth/recover/email", { login: name });
      setSent(r.message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function answer(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await post("/api/auth/recover/answer", { id: quiz.id, answers: picks });
      onToken(r.token);
    } catch (err: any) {
      setQuiz(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const gearDate = quiz?.gearAt ? new Date(quiz.gearAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;

  return (
    <div className="login-page">
      <form className="login-card rc-card" onSubmit={mode === "email" ? byEmail : quiz ? answer : start}>
        <div className="login-brand"><span className="brand-mark" aria-hidden="true">◆</span>Planejador E7</div>
        <h2 className="login-title">Esqueci minha senha</h2>
        {mailEnabled && !quiz && (
          <div className="rc-modes" role="tablist">
            <button type="button" className={mode === "email" ? "on" : ""} onClick={() => { setMode("email"); setError(""); }}>Por e-mail</button>
            <button type="button" className={mode === "gear" ? "on" : ""} onClick={() => { setMode("gear"); setError(""); setSent(""); }}>Pelo gear</button>
          </div>
        )}
        {mode === "email" ? (
          sent ? (
            <p className="modal-ok">{sent}</p>
          ) : (
            <>
              <p className="muted small login-sub">
                Digite o nome da conta ou o e-mail confirmado nela. Mandamos um link para você escolher uma senha nova.
              </p>
              <label className="login-field">
                <span>Nome da conta ou e-mail</span>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" maxLength={254} required />
              </label>
              {error && <p className="err">{error}</p>}
              <button className="primary login-go" disabled={busy || !name.trim()}>
                {busy ? <><span className="spinner" /> Enviando...</> : "Enviar link"}
              </button>
            </>
          )
        ) : !quiz ? (
          <>
            <p className="muted small login-sub">
              Sem e-mail, você confirma que a conta é sua dizendo qual peça está equipada em alguns
              dos seus heróis, segundo o último gear.txt que você importou. Acertando tudo, você escolhe uma senha nova.
            </p>
            <label className="login-field">
              <span>Nome da conta</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" maxLength={30} required />
            </label>
            {error && <p className="err">{error}</p>}
            <button className="primary login-go" disabled={busy || !name.trim()}>
              {busy ? <><span className="spinner" /> Aguarde...</> : error ? "Tentar com perguntas novas" : "Continuar"}
            </button>
          </>
        ) : (
          <>
            <p className="muted small login-sub">
              Conta <b>{quiz.name}</b>. Responda pelo gear.txt importado{gearDate ? ` em ${gearDate}` : ""} (se você trocou
              peças no jogo depois disso, vale o que estava no arquivo). Você tem {quiz.minutes} minutos
              {quiz.triesLeft >= 0 ? ` e, se errar, mais ${quiz.triesLeft} tentativa(s)` : ""}.
            </p>
            {quiz.questions.map((q: any, i: number) => (
              <fieldset key={i} className="rc-q">
                <legend>{i + 1}. Qual {SLOT_PT[q.slot]?.toLowerCase().replace(/s$/, "") || q.slot} está equipad{["boots", "weapon", "armor"].includes(q.slot) ? "a" : "o"} em <b>{q.hero}</b>?</legend>
                {q.options.map((o: any, j: number) => (
                  <label key={j} className={`rc-opt${picks[i] === j ? " on" : ""}`}>
                    <input type="radio" name={`q${i}`} checked={picks[i] === j} onChange={() => setPicks((p) => p.map((x, k) => (k === i ? j : x)))} />
                    <GearOption o={o} />
                  </label>
                ))}
              </fieldset>
            ))}
            {error && <p className="err">{error}</p>}
            <button className="primary login-go" disabled={busy || picks.some((p) => p < 0)}>
              {busy ? <><span className="spinner" /> Conferindo...</> : "Confirmar respostas"}
            </button>
          </>
        )}
        <p className="muted small login-foot">
          {mode === "email" ? "Não cadastrou e-mail? Use as perguntas do gear ou peça a um admin um link." : "Não importou gear ou não lembra? Peça a um admin um link de redefinição."}{" "}
          <button type="button" className="linkish" onClick={onCancel}>Voltar para a entrada</button>
        </p>
      </form>
    </div>
  );
}

// ---------- E-mail da conta ----------

/** Token de confirmação de e-mail na URL (?confirm-email=...), se houver. */
export const confirmEmailTokenFromUrl = () => new URLSearchParams(window.location.search).get("confirm-email") || "";

/** Tela aberta pelo link do e-mail de confirmação: confirma na hora e mostra o resultado. */
export function ConfirmEmail({ token, onDone }: { token: string; onDone: () => void }) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    // Tira o token da barra de endereço: o link é de uso único.
    const url = new URL(window.location.href);
    url.searchParams.delete("confirm-email");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    post("/api/auth/email/confirm", { token })
      .then((r) => setResult({ ok: true, text: `E-mail ${r.email} confirmado na conta ${r.name}. Agora dá para recuperar a senha por ele.` }))
      .catch((e) => setResult({ ok: false, text: e.message }));
  }, [token]);
  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand"><span className="brand-mark" aria-hidden="true">◆</span>Planejador E7</div>
        <h2 className="login-title">Confirmar e-mail</h2>
        {!result ? <p><span className="spinner" /> Confirmando...</p> : <p className={result.ok ? "modal-ok" : "err"}>{result.text}</p>}
        <button className="primary login-go" onClick={onDone} disabled={!result}>Continuar</button>
      </div>
    </div>
  );
}

/** Janela "E-mail" (logado): mostra o e-mail confirmado, cadastra/troca (com confirmação) ou remove. */
export function EmailModal({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = () => api("/api/auth/account").then(setInfo).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function run(path: string, body: any, ok: (r: any) => string) {
    setError("");
    setMsg("");
    setBusy(true);
    try {
      const r = await post(path, body);
      setMsg(ok(r));
      setPassword("");
      setEmail("");
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run("/api/auth/email", { email, password }, (r) => `Mandamos um link para ${r.pendingEmail}. Abra em até ${r.hours} h para confirmar.`);
  };
  const remove = () => run("/api/auth/email/remove", { password }, () => "E-mail removido da conta.");

  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal-card pw-card" onSubmit={save}>
        <div className="modal-head">
          <h2>E-mail da conta</h2>
          <button type="button" className="icon" onClick={onClose} title="Fechar">✕</button>
        </div>
        {!info ? (
          error ? <p className="err">{error}</p> : <p><span className="spinner" /></p>
        ) : (
          <>
            <p className="muted small">
              Opcional. Com um e-mail confirmado, "Esqueci minha senha" manda um link para ele. Ele não aparece para outras pessoas.
            </p>
            <p>E-mail confirmado: <b>{info.email || "nenhum"}</b></p>
            {info.pendingEmail && <p className="muted small">Esperando confirmação: {info.pendingEmail} (confira a caixa de entrada e o spam).</p>}
            {!info.mailEnabled ? (
              <p className="err">O envio de e-mail não está configurado neste servidor.</p>
            ) : (
              <label className="login-field">
                <span>{info.email ? "Trocar para" : "E-mail"}</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} />
              </label>
            )}
            <label className="login-field">
              <span>Senha atual</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
            {error && <p className="err">{error}</p>}
            {msg && <p className="modal-ok">{msg}</p>}
            <div className="modal-foot">
              {info.mailEnabled && <button className="primary" disabled={busy || !email.trim() || !password}>{busy ? "Enviando..." : "Enviar confirmação"}</button>}
              {(info.email || info.pendingEmail) && <button type="button" onClick={remove} disabled={busy || !password}>Remover e-mail</button>}
              <button type="button" onClick={onClose}>Fechar</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
