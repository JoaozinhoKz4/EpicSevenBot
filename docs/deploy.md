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
| `ADMIN_USERS` | Contas que sempre são admin (nomes separados por vírgula) |
| `ALLOW_REGISTRATION` | `false` desliga a criação de contas novas |
| `COOKIE_SECURE` | `true` quando o site estiver em HTTPS |
| `RESET_HOURS`, `PUBLIC_URL` | Validade dos links de redefinição de senha e endereço do site usado no link gerado pelo servidor |
| `GEAR_RECOVERY`, `RECOVERY_MAX_TRIES`, `RECOVERY_WINDOW_HOURS` | "Esqueci minha senha" pelo gear: liga/desliga (padrão ligado), tentativas por conta (3) e janela em horas (24) |
| `RESEND_API_KEY`, `MAIL_FROM` | Envio de e-mail pela API do Resend (recuperação de senha). Sem a chave, a opção por e-mail fica desligada. `MAIL_FROM` precisa ser de um domínio verificado no Resend; `onboarding@resend.dev` serve para testes, mas só entrega para o dono da conta do Resend |
| `HEROES_AUTO_SYNC`, `HEROES_SYNC_HOURS` | Busca automática de heróis novos (lista + status do E7GW): liga/desliga (padrão ligada) e intervalo em horas (24) |
| `PASSWORD_MIN` | Tamanho mínimo de senha nova (padrão 8) |
| `TZ` | Fuso horário do backend (padrão `America/Sao_Paulo`) |
| `WEB_PORT`, `DB_PORT` | Porta pública do site e porta local do Postgres (só 127.0.0.1) |

| `BACKUP_DIR`, `BACKUP_KEEP`, `BACKUP_INTERVAL_HOURS` | Pasta dos backups no host, quantos manter (14) e intervalo em horas (24) |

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
