import assert from "node:assert/strict";
import test from "node:test";
import { linkMail, mailEnabled, parseFrom } from "../src/common/mailer.js";

test("remetente: separa nome e e-mail", () => {
  assert.deepEqual(parseFrom("Planejador E7 <ana@gmail.com>"), { name: "Planejador E7", email: "ana@gmail.com" });
  assert.deepEqual(parseFrom('"Time E7" <x@y.com>'), { name: "Time E7", email: "x@y.com" });
  assert.deepEqual(parseFrom(" ana@gmail.com "), { name: "Planejador E7", email: "ana@gmail.com" });
});

test("e-mail com link: texto e HTML com o mesmo conteúdo, HTML escapado", () => {
  const m = linkMail("a@b.com", "Assunto", {
    title: "Redefinir <senha>",
    intro: ["Olá, Ana & Bia!"],
    label: "Escolher nova senha",
    url: "https://e7.example/?reset=abc",
    notes: ["Vale 24 h."],
    outro: "Não foi você? Ignore.",
  });
  assert.match(m.text, /Escolher nova senha: https:\/\/e7\.example\/\?reset=abc/);
  assert.match(m.text, /- Vale 24 h\./);
  assert.match(m.html!, /Redefinir &lt;senha&gt;/);
  assert.match(m.html!, /Ana &amp; Bia/);
  assert.equal((m.html!.match(/href="https:\/\/e7\.example\/\?reset=abc"/g) || []).length, 2); // botão + link reserva
});

test("provedor: Brevo ou Resend ligam o envio", () => {
  const keep = { b: process.env.BREVO_API_KEY, r: process.env.RESEND_API_KEY };
  delete process.env.BREVO_API_KEY;
  delete process.env.RESEND_API_KEY;
  assert.equal(mailEnabled(), false);
  process.env.BREVO_API_KEY = "x";
  assert.equal(mailEnabled(), true);
  delete process.env.BREVO_API_KEY;
  process.env.RESEND_API_KEY = "y";
  assert.equal(mailEnabled(), true);
  if (keep.b === undefined) delete process.env.BREVO_API_KEY;
  else process.env.BREVO_API_KEY = keep.b;
  if (keep.r === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = keep.r;
});
