# Uso do Planejador E7

Guia das abas e das funções da conta. Deploy em [deploy.md](deploy.md), código em [desenvolvimento.md](desenvolvimento.md).

## Aba Builds

Sugere builds de equipamento a partir do seu `gear.txt` (export do Fribbels/scanner),
usando como alvo as builds equipadas do Samuh (epicseven.takinhaflix.com/samuh).

## Contas, perfis e aba Admin

- Cada conta tem os seus heróis, o seu gear, o seu histórico, os seus drafts de RTA e os seus registros de GvG e Arena.
  Sem login, só a tela de entrada e os dados públicos (heróis, ícones) respondem.
- Nome de conta novo: de 2 a 30 caracteres, só letras sem acento e números (sem espaços nem caracteres especiais).
  Contas criadas antes dessa regra, com acento ou espaço, continuam entrando normalmente.
- Perfis `user` e `admin`. Toda conta nasce `user`; só um admin logado promove outra conta, na aba Admin.
  Não existe admin automático (primeira conta, conta mais antiga ou variável de ambiente). Num banco novo, sem
  nenhum admin, traga os dados de um banco que já tenha um (veja "Levar os dados do banco local" em deploy.md).
- A aba **Admin** só aparece para admins (as rotas `/api/admin/*` respondem 403 para os outros):
  - **Métricas de heróis** (7, 30, 90 dias ou tudo): mais usados, mais pickados (drafts concluídos), mais buildados
    (builds geradas no otimizador) e mais montados nas contas (4+ peças no gear atual), além da tabela com todos os heróis.
  - **Contas e acessos**: perfil, bloqueio (encerra as sessões), encerrar sessões e o que cada conta tem
    (gear, heróis, fotos do histórico, drafts, registros de GvG e Arena). Sempre sobra pelo menos um admin ativo.

## Senha esquecida

Há três caminhos: o e-mail confirmado na conta (opcional), provar a posse da conta pelo gear, ou um link de uso
único gerado por um admin. Todos terminam na mesma tela de nova senha.

- **Por e-mail:** logado, o botão **E-mail** no cabeçalho cadastra um e-mail (pede a senha atual). O servidor manda
  um link de confirmação e o e-mail só passa a valer depois que a pessoa abre esse link; um e-mail confirmado
  pertence a uma conta só. Depois, em "Esqueci minha senha" → **Por e-mail**, basta digitar o nome da conta ou o
  e-mail, e chega um link de redefinição (o mesmo do admin, com validade de `RESET_HOURS`). A resposta na tela é sempre
  a mesma, exista a conta ou não, e cada conta recebe no máximo 3 desses e-mails por hora. O envio usa o Resend
  (`BREVO_API_KEY` ou `RESEND_API_KEY`, veja [deploy.md](deploy.md)); sem a chave, essa opção some da tela.
- **Esqueci minha senha (pelo gear):** na tela de entrada, a pessoa informa a conta e responde 2 perguntas do tipo
  "qual bota está equipada em Arby?", escolhendo entre 4 peças do mesmo slot da própria conta (de preferência com
  o mesmo principal). As perguntas saem do último gear.txt importado na conta. Acertando as duas, segue para a tela
  de nova senha (o mesmo fluxo do link). Cada tentativa vale 10 minutos; a conta tem `RECOVERY_MAX_TRIES` tentativas
  (padrão 3) a cada `RECOVERY_WINDOW_HOURS` (padrão 24 h), e cada endereço IP pode abrir 10 tentativas de recuperação
  por hora, somando gear e e-mail (contadas no banco, na tabela `rate_hits`). Conta inexistente, bloqueada ou sem
  gear suficiente recebe a mesma mensagem, para a tela não revelar quais contas existem.
  `GEAR_RECOVERY=false` desliga esse caminho. As tentativas ficam na tabela `password_recoveries`.
- **Pela aba Admin:** em "Contas e acessos", o botão **Link de senha** gera o link para a conta. O admin manda o link
  para a pessoa, que abre, escolhe a nova senha e já entra. O link vale `RESET_HOURS` (padrão 24 h), funciona uma vez
  só, e gerar outro cancela o anterior. Ao trocar a senha, as sessões abertas da conta são encerradas.
- **Pelo servidor** (quando quem esqueceu a senha é o próprio admin):
  `docker compose exec backend node server/dist/scripts/reset-link.js "Nome da conta"`
  (fora do Docker: `npm run password:reset-link -- "Nome da conta"`). O link completo usa `PUBLIC_URL`.
- **Logado:** o botão **Senha** no cabeçalho troca a senha (pede a atual) e encerra as outras sessões.
- Só o hash (sha256) dos tokens fica no banco (tabela `password_resets` e, para a confirmação de e-mail, `users`).
- Senha nova (cadastro, troca e redefinição) precisa ter pelo menos `PASSWORD_MIN` caracteres (padrão 8). Contas
  antigas com senha mais curta continuam entrando normalmente até trocarem a senha.

## Como usar

Precisa do Docker Desktop (ou do Node 22 e de um PostgreSQL).

- Uso normal: dê dois cliques em `iniciar.bat`. Ele cria o `.env` na primeira vez, sobe tudo no Docker e abre o site.
- Desenvolvimento: com o Postgres no ar (`docker compose up -d db`) e o `.env` preenchido, `npm install` e depois
  `npm run dev`. O backend sobe na porta 8777 e o React (com recarga automática) em http://localhost:5173.
- Testes: `npm test` (regras do bot em `server/src/domain`, sem banco, rodando os `.ts` com o tsx).
- Tipos: `npm run typecheck` confere o backend (código, scripts e testes) e o frontend. O projeto todo é
  TypeScript (`.ts` no backend, `.tsx` nos componentes React); o build do frontend também roda o `tsc`.

Na página: arraste o `gear.txt`, clique nos heróis (✓ = está na sua conta, ★ = tem build do Samuh),
ajuste o alvo se quiser e clique em **Gerar builds**. A ordem dos heróis é a prioridade: o primeiro
escolhe os itens primeiro e os itens não se repetem.

## Aba Draft RTA

Simulador de draft de RTA com estatísticas de partidas Champion+ (win rate, pick/ban, pré-ban,
pós-ban, parceiros e confrontos de cada herói).

- Na primeira vez o backend baixa os dados sozinho (cerca de 1 minuto, ~100 páginas) e guarda em
  `data/rta/<temporada>.json`. Depois usa o cache; se tiver mais de 24 h ele atualiza em segundo plano
  ao iniciar. O botão **Atualizar dados** baixa de novo, e dá para escolher outra temporada.
- Fluxo: pré-bans (2 de cada) → draft (1-2-2-2-2-1) → pós-ban → resultado. Clique nos heróis para marcar
  as suas escolhas e as do oponente; clique no × de um herói para desfazer a partir dele.
- Sugestões: o modelo soma força do herói (win rate suavizado), sinergia média do time e vantagem média
  nos confrontos, e converte em chance de vitória. A nota de pick também considera negar um herói bom ao
  oponente, presença no meta e risco de pós-ban. Com o gear.txt enviado na aba Builds dá para sugerir
  só heróis da sua conta.
- **Minhas partidas** (embaixo do simulador): quando o draft chega ao resultado, ele é salvo na conta (tabela
  `rta_drafts`) com os picks, bans, pós-ban e a chance de vitória prevista. Partidas jogadas fora do simulador
  entram por **+ Registrar partida** (times, pós-bans, 1º pick, resultado e nota). Venci/perdi pode ser marcado
  na hora ou depois (filtro "Sem resultado"). **Win rate por herói** mostra o seu aproveitamento com cada herói
  que você pickou (pós-banido não conta) e contra cada herói do oponente, com filtro de mínimo de partidas e de
  temporada, e compara a chance prevista pelo simulador com o resultado real.
  API: `GET/POST /api/rta/drafts`, `PATCH/DELETE /api/rta/drafts/:id`.
- Código: `server/src/domain/rta/scrape.ts` (leitura do site), `store.ts` (cache e download), `model.ts`
  (modelo e recomendações), `drafts.ts` (histórico), `client/src/components/draft/`. API: `/api/rta/status`, `/api/rta/update`,
  `/api/rta/heroes`, `/api/rta/recommend`, `/api/icon/:code` (ícones com cache em `data/icons/`).

## Aba Prioridades

Separa os heróis da conta (do `gear.txt` enviado na aba Builds) em **Buildar**, **Menos prioritário** e
**Não precisa buildar**, com uma nota de 0 a 100 para RTA e outra para PVE.

- RTA: usa os dados da aba Draft RTA (taxa de pick + metade da taxa de pré-ban, com leve ajuste pelo
  win rate).
- PVE: % das vitórias que usaram o herói em cada estágio de Expedição, Caçadas e Abismo (média de todos os
  estágios + 1/4 do maior uso num estágio). Expedição pesa mais, depois Caçadas, depois Abismo.
- Provação das Constelações não tem estatística pública: usa os times recomendados em guias da comunidade
  para cada um dos 5 chefes (`server/src/domain/pve/constellation.ts`; peça-chave = 100, titular = 60 a 80,
  alternativa = 35, +10 por chefe extra). Atualize essa lista quando os chefes mudarem.
  Salão das Provações e Advento ainda não têm dados.
- Nota final = 1 - (1 - RTA)(1 - PVE): ser forte em um dos dois já basta. Buildar a partir de 55,
  menos prioritário de 25 a 54.
- Clique num herói para ver o motivo e mudar a faixa na mão (fica salvo no navegador). ✓ marca quem já
  tem 4 ou mais itens equipados.
- As estatísticas de PVE ficam em `data/pve/pve.json` e atualizam sozinhas a cada 3 dias (ou no botão
  **Atualizar PVE**). Sem rede, usa o retrato em `server/src/domain/pve/snapshot.json`.
- Código: `server/src/domain/priority.ts`, `server/src/domain/pve/`, `server/src/modules/priority.ts`, `client/src/components/priority/`.
  API: `/api/priority`, `/api/pve/update`.

## Bônus fora do gear (artefato, imprint, EE)

O gear.txt não traz artefato, imprint nem EE. Em **Builds** (botão Ajustar do herói) e em
**Prioridades** (painel do herói) há o mesmo editor, no estilo do modal do Fribbels:

- Artefato e nível (+0 a +30), com a mesma conta do Fribbels (`base × 13` no +30).
- Imprint (SSS a D) e EE com a faixa de valores do herói, tirados do `herodata.json`.
- Estrelas: 6★ despertado (nível 60) ou 5★ despertado (nível 50).
- Outros bônus manuais (ataque/defesa/vida fixos e em %, velocidade, crítico, dano crítico,
  eficácia, resistência) e multiplicadores finais de ataque/defesa/vida.

A escolha fica salva por herói na conta (tabela `hero_extras`) e entra nos status atuais de Prioridades e
no otimizador de Builds (vale mais que o bônus da build do Samuh). Lista de artefatos:
`data/artifactdata.json` (baixado do Fribbels; sem rede usa `server/src/domain/extras/artifacts-snapshot.json`).
Código: `server/src/domain/extras.ts`, `client/src/components/ExtrasEditor.tsx`. API: `/api/artifacts`,
`/api/extras/:code` (GET e PUT).

## Personagens animados

Nas abas os heróis aparecem animados (Spine 3.8), como nas fichas do Takinha Flix: no resultado de
cada build, ao ajustar um herói e no palco de cada time do draft (clique num pick para mostrá-lo) e no herói escolhido na aba Prioridades.
O backend baixa o manifesto e os arquivos de cada herói na primeira vez e guarda em `data/spine/`;
os ícones ficam em `data/icons/`. O runtime oficial da Spine está em `client/public/spine/`.
O botão **Pausar animações** no topo vale para tudo e fica salvo no navegador.

## Aba GvG

Defesas mais enfrentadas na Guerra de Guildas e os times que as derrubam, a partir do relatório
"top 50 defesas" do e7bot (bot do Discord, www.e7bot.top), publicado no E7GW (e7gw.xyz), e dos
relatos do EpicSevenBuilds (epicseven.takinhaflix.com/gvg).

- **Sync** (botão no topo da aba): baixa de novo o top 50 do E7GW, os ataques e as soluções da
  comunidade de cada defesa e os relatos do EpicSevenBuilds (cerca de 1 minuto). Salva em
  `data/gvg/gvg.json`. Se falhar, continua valendo a cópia anterior; sem nenhum Sync vale a cópia
  que vem com o bot (`server/src/domain/gvg/snapshot.json`).
- **Buscar essa defesa no E7GW**: baixa só uma defesa (inclusive trios fora do top 50). Fica em `data/gvg/consultas.json`.
- **Atacar**: filtre pelos heróis da torre inimiga; mostra placar dos times que vencem, com o
  artefato mais usado embaixo de cada herói. Clicando no time: outras opções de artefato e suas notas.
- **Artefatos**: das soluções de GvG do E7GW, das builds do Samuh e do que você escolheu no editor de bônus.
- **Notas**: em cada ataque da lista ou em "Adicionar meu ataque" (3 heróis, artefatos, texto e
  venci/perdi). Ficam na conta (tabela `gvg_attacks`).
- **Quem countera quem**: em cada ataque (placar, dicas, relatos e "Adicionar meu ataque"), a leitura do kit
  dos heróis: o que seu time countera, o que a defesa countera em você, quem matar primeiro, o que fazer e o
  que evitar. O kit vem das skills no EpicSevenBuilds (`/api/heroi/<nome>`): o Sync baixa em `data/gvg/kits.json`;
  sem isso vale `server/src/domain/gvg/kits-snapshot.json`. Regras em `client/src/components/gvg/matchup.ts`.
- **📒 Meu histórico**: seus ataques (com as notas acima) e as suas defesas de guerra: time, artefatos, quem
  atacou e se segurou ou caiu, com o resumo de cada time de defesa (tabela `gvg_defenses`).
- **Minha defesa** e **Atacantes**: o que você monta com a conta e os heróis que mais vencem.

Código: `server/src/domain/gvg/` (`parse.ts` lê o HTML do E7GW, `sync.ts` baixa, `kit.ts` lê o kit, `index.ts` junta tudo),
`client/src/components/gvg/GvgTab.tsx`, `client/src/gvg.css`.
API: `/api/gvg`, `/api/gvg/sync` (GET/POST), `/api/gvg/lookup`, `/api/gvg/notes`, `/api/gvg/defenses`, `/api/artifact-icon/:code`.

## Aba Arena

Melhores ataques para cada defesa de Arena (4 heróis contra a IA).

- O jogo mostra os times que venceram uma defesa no **Guia de Estratégia** (atualização de 19/02/2026,
  abaixo da liga Lenda). Esses números vêm dos servidores da Smilegate direto para o cliente e não têm
  API nem site público, então a aba guarda o que você copia de lá: time, % de vitória e nº de lutas.
- Também entram as suas lutas (✓ Venci / ✗ Perdi), os dados de GvG do E7GW para cada trio que está
  dentro da defesa (com sugestão do 4º herói pela leitura dos kits) e a análise "quem countera quem".
- Ranking: limite inferior de Wilson da taxa de vitória (muitas lutas valem mais que poucas); cada luta
  sua vale 3 lutas do guia; o saldo de kit (counters menos ameaças) soma até ±5 pontos.
- Dados na conta (tabelas `arena_defenses` e `arena_records`). Código: `server/src/domain/arena/index.ts`,
  `client/src/components/arena/` (`arenaRank.ts` tem o ranking). API: `GET /api/arena`,
  `POST/DELETE /api/arena/defenses`, `POST/DELETE /api/arena/records`.

## Login e histórico de builds

- Ao abrir o bot aparece a tela de entrada. Na primeira vez, crie uma conta (nome + senha, guardada com scrypt).
  O login dura 90 dias no navegador.
- Logado, cada gear.txt importado vira uma foto datada da conta (tabela `history_snapshots`; arquivos iguais não duplicam).
- Aba **Histórico**: menu de heróis e, para cada um, as builds ao longo do tempo. Em cada build antiga, cada peça
  mostra onde está hoje (já está nele, em outro herói, solta no inventário ou não existe mais) e quantas trocas faltam.
- Exports antigos do Fribbels podem entrar com a data escolhida em "Adicionar um gear.txt antigo".
- Código: `server/src/modules/auth.ts`, `server/src/domain/history.ts`, `client/src/components/history/`.

## Heróis novos e tipos (elementos)

O herodata do Fribbels demora alguns dias para trazer heróis novos. Por isso o bot tem um catálogo extra
(`server/src/domain/heroes.ts`):

- **EpicSevenBuilds** (`/api/herois`): lista todos os heróis no dia do lançamento, com código, elemento, classe e raridade.
- **E7GW** (`/hero/<nome>`): status base (Lv.60 ★6 desperto) dos heróis que o Fribbels ainda não tem.
- Sem Sync vale `server/src/domain/heroes-snapshot.json` (10/12/2026: Psyche, Nil e Acolyte of the End Kayron).

O botão **⟳ Sync** da aba GvG agora começa por "Heróis e tipos": baixa de novo o herodata do Fribbels, os builds do
Samuh e os artefatos, lê a lista do EpicSevenBuilds e busca os status dos heróis novos no E7GW. Salva em
`data/heroes/catalog.json`. Se alguma fonte falhar, vira aviso e o resto continua. Quando o Fribbels incluir o herói,
os dados dele passam a valer.

Elementos: Fogo, Gelo, Terra, Luz, Trevas e **Éter** (aether, desde 10/12/2026 com a Psyche; vantagem sobre Luz e
Trevas, desvantagem contra Fogo, Gelo e Terra). Um elemento ou classe que o bot ainda não conheça aparece com o nome
cru e cor neutra, nos filtros e nas fichas (`/api/meta`), sem quebrar nada.

## Gear manual (herói que o gear.txt ainda não traz)

Quando sai um herói novo, o gear.txt do Fribbels pode demorar a reconhecê-lo. Pelo botão **✎ Gear manual** (no modal
de importar gear) ou **✎ Gear** em cada herói da aba Builds, dá para:

- marcar que o herói está na sua conta;
- dizer qual peça ele usa em cada slot: **do inventário** (escolhida entre as peças do gear.txt, mostrando quem usa hoje)
  ou **digitada** (conjunto, +, principal e até 4 substatus).

Fica na conta (tabela `manual_heroes`) e é juntado ao gear.txt em todas as abas (Builds, Prioridades, GvG, Arena, Draft).
Peça do inventário escolhida passa a contar como equipada nesse herói.

Ao enviar um **gear.txt novo**, sai do gear manual o que o arquivo já traz: se o arquivo tem o herói, o cadastro dele é
apagado; senão saem as peças do inventário e as digitadas que agora existem iguais no arquivo, e ficam só as que ainda
não existem nele (sem peça sobrando, o cadastro é apagado). O Histórico continua registrando só o gear.txt.

**Exportar/Importar código:** gera um texto `E7GEAR1:...` com o herói e as peças (as do inventário vão completas).
Importar carrega a build no editor sem salvar; peça igual a uma do seu gear.txt entra como "do inventário".

### Ajuste de peças e gear manual no histórico

- Peças novas que o gear.txt traz incompletas (sem slot, nível 0, principal 0, set novo) agora são lidas: o slot sai do
  código da peça e o principal do valor base (x5 no +15). Elas aparecem com "⚠ conferir" na aba Histórico.
- "Ajustar peça" (na build atual da aba Histórico) corrige set, nível, aprimoramento, principal e substatus. O ajuste fica em
  conta (tabela `item_fixes`) pelo id da peça e vale nos próximos gear.txt e também nas fotos antigas do histórico.
- Salvar ajuste de peça ou gear manual cria um registro "✎ Ajuste manual" no histórico, com a data.
- Código: `server/src/domain/itemFixes.ts`, `client/src/components/history/PieceFix.tsx`.

## Reforja (lv85 → 90)

Na aba Builds, a opção **Considerar reforja** faz o otimizador tratar as peças lv85 +15 como se já estivessem
reforjadas (lv90): o principal vai para o valor de lv90 e cada sub ganha conforme o número de rolls. A build mostra
quais peças reforjar (selo "reforjar" e o ganho entre parênteses em cada sub).

O gear.txt não traz os rolls de cada sub, então eles são **estimados** como no Fribbels: cada sub começa com o
mínimo possível para o valor que tem, e os rolls que faltam para o total da raridade (Épico +15 = 9) vão para o sub
mais acima do esperado. Quando o export traz os rolls, eles são usados. A arma da Gaveleet não pode ser reforjada.
`GET /api/reforge` lista as peças que dá para reforjar, da que mais ganha para a que menos ganha (`?stats=spd,chc`
limita a nota a alguns status).

## Dano por skill

Cada build mostra o **dano médio** de cada skill de dano (S1/S2/S3), já com a chance de crítico, contra um alvo com
1500 de defesa. A opção **Ordenar por → dano da S1/S2/S3** escolhe as builds pelo dano: o otimizador gera 4 vezes
mais candidatas pelos atributos, e o dano decide a ordem.

- Multiplicadores: herodata do Fribbels (`rate`, `pow`, escala com vida/defesa/velocidade, penetração, alvos).
- Fórmula: a mesma do Fribbels e do e7calc, ou seja, (ATQ × rate + escalas) × 1,871 × pow × bônus ÷ (DEF × (1 − pen) / 300 + 1),
  com crítico limitado a 350%. Contam os sets de Penetração (alvo único), Torrente e Fúria (contra alvo com efeito negativo).
- Fica de fora o bônus de enhance das skills. Ele é um fator fixo por skill e não muda a ordem entre builds do
  mesmo herói; os números servem para comparar, e o dano no jogo tende a ser um pouco maior.
- Herói que o Fribbels ainda não tem (ex.: Psyche e Bunny Girl Maid Cecilia em 12/2026) fica sem dano até ele
  incluir; o E7GW não publica os multiplicadores.

## Heróis sem dados

O seletor de heróis marca **sem dados** quem ainda não tem status base em lugar nenhum (o otimizador não consegue
montar build) e **E7GW** quem está com status provisórios do E7GW, porque o Fribbels ainda não tem o herói. A parte
"Heróis e tipos" do Sync agora roda sozinha um minuto depois da subida e depois uma vez por dia
(`HEROES_SYNC_HOURS`, padrão 24; `HEROES_AUTO_SYNC=false` desliga).

## Comparar builds

O botão **Comparar**, ao lado do nome do herói nos resultados da aba Builds, mostra a build atual contra:

- a **referência do Samuh** (a mesma cópia que o otimizador usa como alvo);
- a **build anterior** do próprio histórico (o período antes do atual).

Para cada peça aparece o set e o principal dos dois lados e a diferença de cada sub (positivo = a atual tem mais),
e no topo a diferença dos status finais. Peças iguais aparecem como "mesma peça". API: `GET /api/compare/<código>`.

## Sugestão de upgrade de gear

No fim da aba Prioridades, **Sugestão de upgrade → Calcular** roda o otimizador para os 5 heróis de maior nota,
aceitando peças de qualquer aprimoramento e com reforja, e separa:

- **Aprimorar:** peças abaixo de +15 que entram nas melhores builds (mais peso para heróis mais prioritários);
- **Reforjar:** peças lv85 que as melhores builds usam na versão reforjada;
- **Pode vender:** peças +15 livres, sem cadeado, fora de todas essas builds e com nota de subs baixa (pesos do
  Fribbels, abaixo de 30). Confira antes de vender: a nota não sabe de heróis fora da lista.

API: `GET /api/upgrade` (ou `?heroes=c1,c2` para escolher os heróis).

## Compartilhar build

No cartão de cada build: **🔗 Compartilhar** cria um link público, só de leitura (`/?build=<id>`), e copia para a área
de transferência; **🖼 Imagem** baixa um PNG da build, gerado no navegador. O link guarda uma cópia congelada só com o
herói, status, sets, dano e as 6 peças, sem ids nem dados da conta. Quem abre não precisa de login. Cada conta
mantém até 100 links (os mais antigos saem), e apagar a conta apaga os links dela.
