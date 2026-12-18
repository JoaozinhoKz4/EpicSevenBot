import { useState } from "react";
import { SET_PT, SLOT_PT, STAT_PT, fmt } from "../../constants";
import { authApi } from "../../api";
import { cx } from "./styles";
import { Button, Input } from "../../ui";
/** Uma alternativa: a peça com set, principal e subs, como aparece no jogo. */
export function GearOption({ o }: { o: any }) {
  return (
    <span className={cx("rc-opt-body")}>
      <b>{SET_PT[o.set] || o.set}</b> · {STAT_PT[o.main.type] || o.main.type} {fmt(o.main.type, o.main.value)}
      {o.enhance ? <span className={cx("muted")}> (+{o.enhance})</span> : null}
      <span className={cx("muted small rc-subs")}>
        {Object.entries(o.subs || {})
          .map(([k, v]) => `${STAT_PT[k] || k} ${fmt(k, v)}`)
          .join(" · ") || "sem subs"}
      </span>
    </span>
  );
}

/**
 * Esqueci minha senha (sem e-mail): a pessoa informa a conta e responde qual peça está equipada em alguns
 * heróis, segundo o último gear.txt importado. Acertando tudo, segue para a tela de nova senha.
 */
export function RecoverPassword({
  initialName = "",
  mailEnabled = false,
  onToken,
  onCancel,
}: {
  initialName?: string;
  mailEnabled?: boolean;
  onToken: (token: string) => void;
  onCancel: () => void;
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
      const q = await authApi.recoverStart(name);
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
      const r = await authApi.recoverEmail(name);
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
      const r = await authApi.recoverAnswer(quiz.id, picks);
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
    <div className={cx("login-page")}>
      <form className={cx("login-card rc-card")} onSubmit={mode === "email" ? byEmail : quiz ? answer : start}>
        <div className={cx("login-brand")}>
          <span className={cx("brand-mark")} aria-hidden="true">
            ◆
          </span>
          Planejador E7
        </div>
        <h2 className={cx("login-title")}>Esqueci minha senha</h2>
        {mailEnabled && !quiz && (
          <div className={cx("rc-modes")} role="tablist">
            <Button
              type="button"
              className={cx(mode === "email" ? "on" : "")}
              onClick={() => {
                setMode("email");
                setError("");
              }}
            >
              Por e-mail
            </Button>
            <Button
              type="button"
              className={cx(mode === "gear" ? "on" : "")}
              onClick={() => {
                setMode("gear");
                setError("");
                setSent("");
              }}
            >
              Pelo gear
            </Button>
          </div>
        )}
        {mode === "email" ? (
          sent ? (
            <p className={cx("modal-ok")}>{sent}</p>
          ) : (
            <>
              <p className={cx("muted small login-sub")}>
                Digite o nome da conta ou o e-mail confirmado nela. Mandamos um link para você escolher uma senha nova.
              </p>
              <label className={cx("login-field")}>
                <span>Nome da conta ou e-mail</span>
                <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" maxLength={254} required />
              </label>
              {error && <p className={cx("err")}>{error}</p>}
              <Button type="submit" variant="primary" className={cx("login-go")} disabled={busy || !name.trim()}>
                {busy ? (
                  <>
                    <span className={cx("spinner")} /> Enviando...
                  </>
                ) : (
                  "Enviar link"
                )}
              </Button>
            </>
          )
        ) : !quiz ? (
          <>
            <p className={cx("muted small login-sub")}>
              Sem e-mail, você confirma que a conta é sua dizendo qual peça está equipada em alguns dos seus heróis, segundo o último
              gear.txt que você importou. Acertando tudo, você escolhe uma senha nova.
            </p>
            <label className={cx("login-field")}>
              <span>Nome da conta</span>
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" maxLength={30} required />
            </label>
            {error && <p className={cx("err")}>{error}</p>}
            <Button type="submit" variant="primary" className={cx("login-go")} disabled={busy || !name.trim()}>
              {busy ? (
                <>
                  <span className={cx("spinner")} /> Aguarde...
                </>
              ) : error ? (
                "Tentar com perguntas novas"
              ) : (
                "Continuar"
              )}
            </Button>
          </>
        ) : (
          <>
            <p className={cx("muted small login-sub")}>
              Conta <b>{quiz.name}</b>. Responda pelo gear.txt importado{gearDate ? ` em ${gearDate}` : ""} (se você trocou peças no jogo
              depois disso, vale o que estava no arquivo). Você tem {quiz.minutes} minutos
              {quiz.triesLeft >= 0 ? ` e, se errar, mais ${quiz.triesLeft} tentativa(s)` : ""}.
            </p>
            {quiz.questions.map((q: any, i: number) => (
              <fieldset key={i} className={cx("rc-q")}>
                <legend>
                  {i + 1}. Qual {SLOT_PT[q.slot]?.toLowerCase().replace(/s$/, "") || q.slot} está equipad
                  {["boots", "weapon", "armor"].includes(q.slot) ? "a" : "o"} em <b>{q.hero}</b>?
                </legend>
                {q.options.map((o: any, j: number) => (
                  <label key={j} className={cx(`rc-opt${picks[i] === j ? " on" : ""}`)}>
                    <input
                      type="radio"
                      name={`q${i}`}
                      checked={picks[i] === j}
                      onChange={() => setPicks((p) => p.map((x, k) => (k === i ? j : x)))}
                    />
                    <GearOption o={o} />
                  </label>
                ))}
              </fieldset>
            ))}
            {error && <p className={cx("err")}>{error}</p>}
            <Button type="submit" variant="primary" className={cx("login-go")} disabled={busy || picks.some((p) => p < 0)}>
              {busy ? (
                <>
                  <span className={cx("spinner")} /> Conferindo...
                </>
              ) : (
                "Confirmar respostas"
              )}
            </Button>
          </>
        )}
        <p className={cx("muted small login-foot")}>
          {mode === "email"
            ? "Não cadastrou e-mail? Use as perguntas do gear ou peça a um admin um link."
            : "Não importou gear ou não lembra? Peça a um admin um link de redefinição."}{" "}
          <Button type="button" className={cx("linkish")} onClick={onCancel}>
            Voltar para a entrada
          </Button>
        </p>
      </form>
    </div>
  );
}

// ---------- E-mail da conta ----------
