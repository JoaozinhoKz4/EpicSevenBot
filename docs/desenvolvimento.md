# Desenvolvimento

Stack: backend em Node com NestJS + TypeORM (PostgreSQL) e frontend em React (Vite), em npm workspaces.

## Backend (NestJS + TypeORM)

- `server/src/main.ts` sobe o Nest; `app.module.ts` liga os controllers. As migrations rodam sozinhas na subida.
- `server/src/database/entities.ts`: entidades do banco. Tudo que é da conta tem `userId` e é apagado junto com ela:
  `users`, `sessions`, `gear_files` (gear.txt atual), `user_heroes` (heróis da conta, refeitos a cada gear),
  `hero_extras` (artefato/imprint/EE), `manual_heroes` (gear manual), `item_fixes` (ajuste de peças),
  `history_snapshots` (histórico de builds), `rta_drafts` (drafts de RTA), `gvg_attacks` e `gvg_defenses`
  (ataques e defesas de GvG), `arena_defenses` e `arena_records` (Arena) e `usage_events` (métricas do admin).
- `server/src/database/migrations/`: migrations. Depois de mudar uma entidade:
  `npm run migration:generate -w server -- src/database/migrations/Nome` (com o Postgres do Docker no ar).
- `server/src/modules/`: controllers por assunto (`auth`, `admin`, `metrics`, `gear`, `history`, `rta`, `priority`,
  `gvg`, `arena`, `catalog`). As rotas continuam em `/api/...`.
- `server/src/common/`: sessão por cookie, guarda de acesso (login obrigatório; `@Public()` e `@AdminOnly()`),
  e o estado de cada conta (`user-state.service.ts`): na primeira requisição a conta é carregada do banco e fica em
  memória; as regras do bot leem dela e cada mudança vira gravação no banco antes da resposta. Use um backend só
  (o cache é do processo).
- `server/src/domain/`: as regras do bot (leitura do gear, status, otimizador, draft, prioridades, GvG, Arena,
  histórico). Elas leem os dados da conta da requisição por `domain/context.ts`.
- Caches baixados da internet (herodata, builds do Samuh, RTA, PVE, GvG, ícones, animações) são iguais para todos e
  ficam em arquivos (`DATA_DIR`, volume `cache` no Docker).

**Dados da versão anterior.** Com o Docker no ar, `npm run legacy:import` leva para as tabelas novas o que estava na
tabela `app_files` (ou numa pasta, com `-- --dir ../data`): contas, histórico de cada conta e, para a conta admin
(ou `-- --owner "Nome"`), o gear atual, bônus, gear manual, ajustes, notas de GvG e Arena, que antes eram de todos.
Pode rodar de novo sem duplicar nada.

## Estrutura das regras (server/src/domain)

- `gear.ts`: lê o export (nomes do Fribbels ou nomes crus do jogo).
- `stats.ts`: status finais com a mesma conta do Fribbels (base + bônus + itens + sets).
  O teste confere com os status de referência do Samuh em todas as builds completas dele.
- `data.ts`: status base dos heróis (dados do Fribbels) e builds do Samuh viram o alvo de
  cada herói: sets, status principal de colar/anel/botas, status finais e bônus de artefato/imprint/EE.
  Os dados são baixados para `DATA_DIR` na primeira execução.
- `optimizer.ts`: escolhe os melhores itens de cada slot, combina as metades,
  respeita sets e mínimos e dá nota = % da build de referência (100 = igual ao Samuh).
  Se o inventário não fecha os sets da referência, tenta com sets livres e avisa.
- `client/`: frontend React.

Para atualizar heróis e builds do Samuh: `POST /api/update-data` (admin).


## Testes e CI

- `npm run typecheck`: confere os tipos do backend e do frontend.
- `npm test`: testes do backend (`server/test`, com `node:test` via `tsx`), incluindo a conta dos atributos contra as builds do Samuh.
- `npm run build`: build do backend e do frontend.

Testes de ponta a ponta da API (`server/test/api.e2e.test.ts`): sobem o backend compilado contra um Postgres de
verdade e testam cadastro, login, e-mail, recuperação e limites. Só rodam com `TEST_DATABASE_URL` definida e
**apagam o banco** a cada execução. Eles usam o `server/dist` porque o tsx não gera os metadados de decorators de que
o Nest precisa. Para rodar localmente:

```bash
docker run -d --name e7bot-test-db -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:17-alpine
npm run build
TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/postgres npm test
```

O e-mail nos testes não sai de verdade: `setMailTransport` (em `server/src/common/mailer.ts`) troca o envio por uma lista.

O workflow `.github/workflows/ci.yml` roda typecheck, build e testes (com um Postgres de serviço) a cada push e pull
request no GitHub (Node 22, `npm ci`).
