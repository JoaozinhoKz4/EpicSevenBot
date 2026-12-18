// Envio de e-mail pela API HTTP do Resend (https://resend.com/docs/api-reference/emails/send-email).
// Usamos a API e não SMTP porque o deploy é no Render, cujo plano gratuito não deixa abrir conexões SMTP.
//
// Variáveis: RESEND_API_KEY (sem ela o envio fica desligado) e MAIL_FROM (remetente, de um domínio
// verificado no Resend; para testes o Resend aceita "onboarding@resend.dev", que só entrega para o
// e-mail do dono da conta do Resend).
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

async function resendTransport(mail: Mail) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: mailFrom(), to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

let transport: Transport | null = null;

export const mailFrom = () => process.env.MAIL_FROM || "Planejador E7 <onboarding@resend.dev>";

/** O servidor consegue mandar e-mail? (há chave do Resend ou um envio falso de teste) */
export const mailEnabled = () => !!transport || !!process.env.RESEND_API_KEY;

/** Só para testes: troca o envio por uma função falsa (null volta ao Resend). */
export function setMailTransport(t: Transport | null) {
  transport = t;
}

/**
 * Manda um e-mail. Nunca lança: devolve false se não deu (sem chave ou erro do Resend) e registra no log,
 * para que uma falha no e-mail não vire erro 500 na tela nem revele se a conta existe.
 */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!mailEnabled()) {
    log.warn(`E-mail para ${mail.to} não enviado: RESEND_API_KEY não configurada.`);
    return false;
  }
  try {
    await (transport || resendTransport)(mail);
    return true;
  } catch (e) {
    log.error(`Falha ao enviar e-mail para ${mail.to}: ${(e as Error).message}`);
    return false;
  }
}

/** Escapa texto para o HTML do e-mail. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** E-mail simples com um botão de link (texto puro e HTML com o mesmo conteúdo). */
export function linkMail(to: string, subject: string, intro: string, label: string, url: string, outro: string): Mail {
  return {
    to,
    subject,
    text: `${intro}\n\n${label}: ${url}\n\n${outro}`,
    html: `<p>${esc(intro)}</p><p><a href="${esc(url)}" style="display:inline-block;padding:10px 16px;background:#3b6fd8;color:#fff;border-radius:6px;text-decoration:none">${esc(label)}</a></p><p style="color:#666;font-size:13px">${esc(outro)}<br>${esc(url)}</p>`,
  };
}
