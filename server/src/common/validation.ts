// Validação dos corpos das rotas (DTOs com class-validator).
// O DTO confere a forma (tipos e campos conhecidos); as regras do jogo continuam no domain, com as mensagens dela.
// Erro de validação sai no formato único da API: { error: "mensagem" } (ver ErrorFilter).
import { BadRequestException, ValidationPipe, type ValidationError } from "@nestjs/common";
import { ValidateBy, type ValidationOptions } from "class-validator";

/** Primeira mensagem de erro, descendo nos objetos aninhados. */
function firstMessage(errors: ValidationError[]): string {
  for (const e of errors) {
    const msg = Object.values(e.constraints || {})[0];
    if (msg) return msg;
    const inner = firstMessage(e.children || []);
    if (inner) return inner;
  }
  return "Dados inválidos.";
}

export const validationPipe = new ValidationPipe({
  // Sem whitelist: os objetos aninhados (gear, builds, drafts) são limpos pelo domain, campo a campo.
  whitelist: false,
  forbidUnknownValues: false,
  stopAtFirstError: true,
  exceptionFactory: (errors) => new BadRequestException(firstMessage(errors)),
});

/** Número, texto numérico ou vazio: formulários mandam "12" e "12,5" tanto quanto 12. */
export function IsNumberish(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: "isNumberish",
      validator: {
        validate: (v) =>
          v === "" ||
          (typeof v === "number" && Number.isFinite(v)) ||
          (typeof v === "string" && Number.isFinite(Number(v.replace(",", ".")))),
        defaultMessage: (a) => `${a?.property}: informe um número.`,
      },
    },
    options,
  );
}
