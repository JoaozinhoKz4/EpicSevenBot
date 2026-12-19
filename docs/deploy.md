# Deploy

## Rodar com Docker

Sobe três serviços: PostgreSQL (`db`), backend NestJS (`backend`) e frontend React servido pelo nginx (`frontend`,
que repassa `/api` para o backend).

1. Copie `.env.example` para `.env` e troque pelo menos `POSTGRES_PASSWORD` (e o mesmo valor dentro de `DATABASE_URL`).
2. `docker compose up -d --build` (ou dois cliques no `iniciar.bat`, que faz isso e abre o site).
3. Abra http://localhost:8080 (porta em `WEB_PORT`).

O `.env` não vai para o Git. Variáveis principais:

| Variável | Para quê |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Usuário, senha e banco do Postgres |
| `DATABASE_URL` | Conexão para rodar o backend, as migrations ou o `legacy:import` fora do Docker (no Docker o compose monta sozinho) |
| `DATABASE_SSL` | `true` para banco gerenciado que exige SSL |
| `ALLOW_REGISTRATION` | `false` desliga a criação de contas novas |
| `COOKIE_SECURE` | `true` quando o site estiver em HTTPS |
| `RESET_HOURS`, `PUBLIC_URL` | Validade dos links de redefinição de senha e endereço do site usado no link gerado pelo servidor |
| `GEAR_RECOVERY`, `RECOVERY_MAX_TRIES`, `RECOVERY_WINDOW_HOURS` | "Esqueci minha senha" pelo gear: liga/desliga (padrão ligado), tentativas por conta (3) e janela em horas (24) |
| `BREVO_API_KEY` | Envio de e-mail pela API do Brevo (tem prioridade sobre o Resend). O `MAIL_FROM` pode ser um e-mail comum, como um Gmail, verificado em Brevo > Senders: não precisa de domínio próprio. Por sair de servidores que não são do Google, um remetente `@gmail.com` tem mais chance de cair no spam |
| `RESEND_API_KEY`, `MAIL_FROM` | Envio de e-mail pela API do Resend (recuperação de senha). Sem nenhuma das duas chaves, a opção por e-mail fica desligada. `MAIL_FROM` precisa ser de um domínio verificado no Resend; `onboarding@resend.dev` serve para testes, mas só entrega para o dono da conta do Resend |
| `HEROES_AUTO_SYNC`, `HEROES_SYNC_HOURS` | Busca automática de heróis novos (lista + status do E7GW): liga/desliga (padrão ligada) e intervalo em horas (24) |
| `PASSWORD_MIN` | Tamanho mínimo de senha nova (padrão 8) |
| `TZ` | Fuso horário do backend (padrão `America/Sao_Paulo`) |
| `WEB_PORT`, `DB_PORT` | Porta pública do site e porta local do Postgres (só 127.0.0.1) |

| `BACKUP_DIR`, `BACKUP_KEEP`, `BACKUP_INTERVAL_HOURS` | Pasta dos backups no host, quantos manter (14) e intervalo em horas (24) |

## Render

O `render.yaml` da raiz é um Blueprint: cria um Web Service (Docker, `Dockerfile` da raiz, plano free) e um
PostgreSQL 17 (plano free), os dois na região Virginia. Na imagem da raiz o backend serve a API e o build do React
na mesma porta, sem nginx.

1. No painel do Render: **New > Blueprint**, escolha o repositório e confirme. Ele pede os valores marcados como
   `sync: false`:
   - `BREVO_API_KEY` (ou `RESEND_API_KEY`) e `MAIL_FROM`: os mesmos do `.env` (sem chave, a recuperação por e-mail fica desligada).
   - `PUBLIC_URL`: pode ficar vazio; o backend usa o endereço `https://<serviço>.onrender.com` do Render.
2. Espere o primeiro deploy. As migrations criam as tabelas vazias.
3. Leve os dados do banco local (veja abaixo) e reinicie o serviço (**Manual Deploy > Restart service**), porque o
   backend guarda em memória o estado das contas.

### Levar os dados do banco local

O banco do Blueprint só aceita conexões de dentro do Render. Para restaurar da sua máquina, em **e7bot-db >
Networking** adicione o seu IP e copie a *External Database URL*. Com o Postgres local rodando
(`DB_PORT=5433 docker compose up -d db`):

```bash
docker compose exec -T db sh -c 'pg_dump --format=custom --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > backups/e7bot-render.dump
docker run --rm -i postgres:17-alpine pg_restore --clean --if-exists --no-owner --no-privileges -d "<External Database URL>" < backups/e7bot-render.dump
```

Depois tire o seu IP da lista de novo. Os erros de `pg_restore` sobre objetos que não existiam são normais no `--clean`.

### Limites do plano free

- O serviço dorme depois de 15 minutos sem acesso; a primeira visita depois disso demora cerca de um minuto.
- O disco é apagado a cada reinício: herodata, builds do Samuh, RTA, PVE e ícones são baixados de novo na subida.
  Com `DATA_BEST_EFFORT=true`, uma fonte fora do ar só gera aviso no log; reinicie o serviço ou chame `POST /api/update-data` logado como admin para tentar de novo.
- O Postgres free do Render expira 30 dias depois de criado (o Render avisa antes). Faça backup (abaixo) e,
  para manter, mude o banco para um plano pago.

## Backup e restauração do banco

O serviço `backup` do docker-compose roda `scripts/db-backup.sh`. Ele faz um `pg_dump` ao subir e depois a cada
`BACKUP_INTERVAL_HOURS`, grava em `BACKUP_DIR` (padrão `./backups`, que fica fora do Git) e mantém só os `BACKUP_KEEP` mais recentes.

Backup na hora: `docker compose exec backup sh /db-backup.sh`

Restaurar (apaga e recria os objetos do banco com o conteúdo do arquivo):

```bash
docker compose stop backend
docker compose exec -T db pg_restore --clean --if-exists --no-owner \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backups/e7bot-AAAAMMDD-HHMMSS.dump
docker compose start backend
```

### Banco fora do Docker (ex.: Render)

O mesmo script funciona com qualquer Postgres. Use a *External Database URL* do painel do Render
(é preciso ter o `pg_dump` 17 instalado na máquina):

```bash
DATABASE_URL="postgres://..." BACKUP_DIR=./backups sh scripts/db-backup.sh
pg_restore --clean --if-exists --no-owner -d "postgres://..." backups/e7bot-AAAAMMDD-HHMMSS.dump
```

Veja se o seu plano do Render já faz backups automáticos. Se não fizer, rode o script com frequência.
