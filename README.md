# Planejador E7 (Bot Epic Seven)

Três abas: **Builds** (sugestão de equipamento), **Draft RTA** (simulador de picks e bans) e
**Prioridades** (quais heróis da conta buildar primeiro), além de GvG, Arena e histórico de builds.

Stack: backend em Node com **NestJS + TypeORM** (PostgreSQL) e frontend em **React (Vite)**, em npm workspaces.

## Documentação

- [Uso](docs/uso.md): o que cada aba faz, contas, senha esquecida, gear manual.
- [Deploy](docs/deploy.md): Docker, variáveis do `.env`, backup e restauração do banco.
- [Desenvolvimento](docs/desenvolvimento.md): estrutura do backend, regras em `server/src/domain`, testes e CI.
- [Roadmap](ROADMAP.md): o que vem pela frente.

## Começo rápido

```bash
cp .env.example .env      # ajuste as senhas
docker compose up -d --build
# abra http://localhost:8080
```

Para desenvolver: `npm install` e `npm run dev` (API + Vite em http://localhost:5173).
