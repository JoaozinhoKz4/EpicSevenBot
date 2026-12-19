// Envio de e-mail por API HTTP: Brevo (https://developers.brevo.com/reference/sendtransacemail) ou Resend
// (https://resend.com/docs/api-reference/emails/send-email). Usamos API e não SMTP porque o deploy é no Render,
// cujo plano gratuito não deixa abrir conexões SMTP.
//
// Variáveis:
// - BREVO_API_KEY: usa o Brevo. O remetente (MAIL_FROM) pode ser um e-mail comum (ex.: Gmail) verificado em
//   Brevo > Senders, sem domínio próprio. Tem prioridade sobre o Resend.
// - RESEND_API_KEY: usa o Resend. O remetente precisa ser de um domínio verificado; "onboarding@resend.dev"
//   só entrega para o e-mail do dono da conta do Resend.
// - MAIL_FROM: remetente, "Nome <email@exemplo.com>" ou só o e-mail.
// Sem nenhuma das chaves o envio fica desligado.
import { Logger } from "@nestjs/common";

const log = new Logger("Mail");

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Função que de fato envia; os testes trocam por uma falsa com setMailTransport. */
type Transport = (mail: Mail) => Promise<void>;

/** Separa "Nome <email>" em nome e e-mail (sem nome, usa "Planejador E7"). */
export function parseFrom(from: string) {
  const m = /^\s*(.*?)\s*<\s*([^<>\s]+)\s*>\s*$/.exec(from);
  return m ? { name: m[1].replace(/^"|"$/g, "") || "Planejador E7", email: m[2] } : { name: "Planejador E7", email: from.trim() };
}

async function brevoTransport(mail: Mail) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": String(process.env.BREVO_API_KEY), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: parseFrom(mailFrom()),
      to: [{ email: mail.to }],
      subject: mail.subject,
      textContent: mail.text,
      htmlContent: mail.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Brevo respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

async function resendTransport(mail: Mail) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: mailFrom(), to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Provedor configurado: Brevo tem prioridade; null quando não há chave. */
const providerTransport = (): Transport | null =>
  process.env.BREVO_API_KEY ? brevoTransport : process.env.RESEND_API_KEY ? resendTransport : null;

let transport: Transport | null = null;

export const mailFrom = () => process.env.MAIL_FROM || "Planejador E7 <onboarding@resend.dev>";

/** O servidor consegue mandar e-mail? (há chave do Brevo ou do Resend, ou um envio falso de teste) */
export const mailEnabled = () => !!transport || !!providerTransport();

/** Só para testes: troca o envio por uma função falsa (null volta ao provedor configurado). */
export function setMailTransport(t: Transport | null) {
  transport = t;
}

/**
 * Manda um e-mail. Nunca lança: devolve false se não deu (sem chave ou erro do provedor) e registra no log,
 * para que uma falha no e-mail não vire erro 500 na tela nem revele se a conta existe.
 */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!mailEnabled()) {
    log.warn(`E-mail para ${mail.to} não enviado: nem BREVO_API_KEY nem RESEND_API_KEY configuradas.`);
    return false;
  }
  try {
    await (transport || providerTransport()!)(mail);
    return true;
  } catch (e) {
    log.error(`Falha ao enviar e-mail para ${mail.to}: ${(e as Error).message}`);
    return false;
  }
}

/** Escapa texto para o HTML do e-mail. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface LinkMailContent {
  /** Título grande do corpo do e-mail. */
  title: string;
  /** Parágrafos antes do botão. */
  intro: string[];
  /** Texto do botão. */
  label: string;
  url: string;
  /** Itens do quadro "Bom saber" (validade, uso único...). */
  notes: string[];
  /** Aviso final em destaque menor (ex.: "se não foi você..."). */
  outro: string;
}

/**
 * E-mail transacional com um botão de link. Texto puro e HTML com o mesmo conteúdo.
 * O HTML usa tabelas e estilos inline (o que os clientes de e-mail, Gmail e Outlook incluídos, entendem),
 * fundo claro para leitura e as cores do app no cabeçalho e no botão.
 */
export function linkMail(to: string, subject: string, c: LinkMailContent): Mail {
  const text = [
    c.title,
    "",
    ...c.intro,
    "",
    `${c.label}: ${c.url}`,
    "",
    ...c.notes.map((n) => `- ${n}`),
    "",
    c.outro,
    "",
    "Planejador E7",
  ].join("\n");
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const p = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b3140">${esc(t)}</p>`;
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef1f6;${font}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.intro[0] || c.title)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f6;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #dfe3ea">
  <tr><td style="background:#14161b;padding:18px 28px;${font};font-size:17px;font-weight:700;color:#e7e9ee">
    <span style="color:#6aa8ff">&#9670;</span>&nbsp; Planejador E7
  </td></tr>
  <tr><td style="padding:28px 28px 8px;${font}">
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#14161b">${esc(c.title)}</h1>
    ${c.intro.map(p).join("\n    ")}
  </td></tr>
  <tr><td align="center" style="padding:8px 28px 24px">
    <a href="${esc(c.url)}" style="display:inline-block;padding:14px 28px;background:#2f6fe0;color:#ffffff;border-radius:8px;${font};font-size:16px;font-weight:700;text-decoration:none">${esc(c.label)}</a>
  </td></tr>
  <tr><td style="padding:0 28px 20px;${font}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7fc;border-left:4px solid #6aa8ff;border-radius:6px">
      <tr><td style="padding:14px 18px;${font};font-size:14px;line-height:1.6;color:#2b3140">
        <b style="color:#14161b">Bom saber</b>
        <ul style="margin:6px 0 0;padding-left:18px">${c.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:0 28px 24px;${font};font-size:13px;line-height:1.6;color:#5b6273">
    O botão não abre? Copie e cole este endereço no navegador:<br>
    <a href="${esc(c.url)}" style="color:#2f6fe0;word-break:break-all">${esc(c.url)}</a>
  </td></tr>
  <tr><td style="padding:16px 28px;background:#f7f8fa;border-top:1px solid #e6e9ef;${font};font-size:12px;line-height:1.6;color:#6b7280">
    ${esc(c.outro)}
  </td></tr>
</table>
<p style="margin:16px 0 0;${font};font-size:12px;color:#8a91a1">Planejador E7 &middot; e-mail automático, não precisa responder.</p>
</td></tr></table>
</body></html>`;
  return { to, subject, text, html };
}
