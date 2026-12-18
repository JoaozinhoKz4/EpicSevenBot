# Padrões de código

Guia do que se espera em código novo. As etapas 5 a 9 do plano de padronização migraram o código antigo.

## Geral

- Formatação: Prettier, com a configuração na raiz (`.prettierrc.json`: 140 colunas, aspas duplas, vírgula final).
  `npm run format` formata tudo; o CI roda `npm run format:check` e falha se algum arquivo estiver fora do padrão.
- Lint: ESLint nos dois workspaces (`npm run lint` na raiz). Import ou variável sem uso é erro no backend;
  parâmetro que precisa existir mas não é usado começa com `_`.
- `.git-blame-ignore-revs` lista o commit que só formatou o código. Para o `git blame` pular esse commit:
  `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## Frontend (client/)

### Estilo
- **Nada de `style={{...}}` inline.** O ESLint (`npm run lint`) avisa e, a partir da etapa 6, barra no CI.
  A única exceção é `src/ui/ProgressBar.tsx`, que recebe a largura da barra calculada em tempo de execução.
- Cores, espaçamentos, raios e fontes vêm de `src/ui/tokens.css` (`var(--space-2)`, `var(--accent)`...).
  Não use valores soltos (`#6aa8ff`, `12px`) se existir um token para isso.
- Cada tela e componente tem seu **CSS Module** (`Componente.module.css` ou `pasta/aba.module.css`) ao lado dele.
  Nas telas, as classes passam pelo `cx` do módulo (`const cx = bindStyles(styles)`, de `src/ui/cx.ts`):
  `className={cx("g-row", selected && "on")}`. Nome que existe no módulo vira a classe com escopo; o resto
  (utilitárias como `muted`, `small`, `row`) passa como está.
- Prioridade do CSS por camadas: `@layer base` (reset dos elementos) < `@layer ui` (componentes de `src/ui`) <
  CSS das telas (sem camada). Uma tela sempre consegue ajustar um componente com `className`.
- CSS global só em `src/styles/global.css` (elementos, utilitárias e o visual compartilhado das peças de gear) e
  `src/styles/layout.css` (casca do app e modo "cabe na tela"). Classe nova de tela não vai para lá.
- Tamanho de algo que varia por uso (ex.: altura do palco do herói) vai numa classe passada pelo pai,
  não numa prop de pixel.
- Valor que vem do servidor (ex.: cor de um elemento novo) vira uma regra numa folha de estilo gerada
  (veja `registerElementColor` em `components/draft/draftLogic.ts`), não estilo inline.

### Componentes (src/ui)
Feitos sobre o **Radix UI Primitives** (pacote `radix-ui`), que dá acessibilidade (teclado, foco, ARIA) sem
impor visual; o visual vem do CSS Module de cada um. Importe sempre de `src/ui` (`import { Button } from "../../ui"`).

- `Button` (`variant`: default, primary, ghost, danger; `size`: md, sm, icon; `active` para alternância) e
  `IconButton` (exige `label`).
- `Input`, `Select` (o `<select>` nativo, de propósito: no celular abre o seletor do sistema), `Checkbox`, `Switch`.
- `Modal` (Radix Dialog), `Tabs` (Radix Tabs), `Tooltip` (Radix Tooltip; o `TooltipProvider` já está no `main.tsx`).
- `Card` (seção com título, número do passo e ações), `Badge`, `Spinner`, `EmptyState`.
- `ProgressBar` (Radix Progress): `value` de 0 a 100, `tone`, `size` (xs, sm, lg com texto), `minVisible`,
  `striped`. `className` muda o trilho e `fillClassName` muda a parte preenchida.
- `HeroIcon` e `ArtifactIcon`: tamanho por `size` (vai nos atributos width/height); sem imagem mostram um
  espaço reservado em SVG.

Telas usam esses componentes em vez de `<button>`, `<select>`, `<input>` de texto e modais feitos à mão. Checkbox,
radio e arquivo continuam nativos (o reset base cuida deles). Para ajustar um componente numa tela, passe `className` com uma classe da tela; não crie variações
copiando o componente.

### Dados (src/api)
- Nenhuma tela chama `fetch` direto: as rotas ficam em `src/api/` (`gearApi`, `rtaApi`, `gvgApi`, `authApi`...),
  uma função por rota, e o cliente (`src/api/client.ts`) cuida do JSON, dos cabeçalhos e dos erros.
- Erro de API sempre chega como `ApiError` (`message` com o texto do servidor e `status`; 0 = sem conexão).
- Contratos compartilhados com o server ficam em `shared/api.d.ts` (só tipos). O server declara o retorno do
  controller com eles e o client lê com os mesmos tipos. Rota nova ou alterada: atualize o contrato.

### Organização das telas
- Cada aba é uma pasta em `components/` com a tela (`XxxTab.tsx`, fina), subcomponentes em arquivos próprios,
  constantes e formatadores em `shared.ts` e, quando a tela busca e sincroniza dados, um hook (`useGvgData.ts`).
- Meta de tamanho: até ~250 linhas por arquivo de tela.

### Tipos
- `strict: true` no client. `noImplicitAny` continua desligado: muitas funções antigas recebem parâmetros sem tipo
  e os estados vindos da API são `any`. Código novo declara tipos; respostas de API ganham contrato em
  `shared/api.d.ts` conforme forem mexidas.

## Backend (server/)

### Organização
- `src/modules/<assunto>.ts`: controller Nest (rotas) e, quando precisa, o service do assunto. Fino: lê a
  requisição, chama o domain e monta a resposta.
- `src/modules/dto/`: os corpos das rotas (`auth.dto.ts`, `game.dto.ts`).
- `src/domain/`: as regras do jogo e do bot. Quando um arquivo mistura regra e armazenamento, a regra vai para um
  arquivo próprio, sem I/O: `historySnapshot.ts` monta a foto do gear e `history.ts` guarda; em `gvg/notes.ts`,
  `makeNote` monta a nota e `addNote` grava.
- `src/common/`: o que vale para todas as rotas (sessão, erros, validação, e-mail).
- Nomes de arquivo: camelCase no domain (`itemFixes.ts`) e kebab-case quando o arquivo é de infraestrutura do Nest
  (`user-state.service.ts`). Os exports são nomeados; nada de `export default` (a exceção é `database/cli.ts`, que o CLI do TypeORM exige).

### Validação e erros
- Toda rota com corpo recebe um DTO (classe com class-validator), nunca `body: any`. O pipe global
  (`common/validation.ts`) valida antes do controller.
- O DTO confere a forma (tipo dos campos, valores fechados como `"win" | "loss"`). As regras do jogo, como o
  mínimo da senha ou os 3 heróis da defesa, ficam no domain ou no service, com as mensagens deles.
- Campo que o formulário pode mandar como `"12"` ou `12` usa `@IsNumberish()`.
- Toda resposta de erro tem o formato `{ "error": "mensagem em português" }`, também nos erros de validação (só a
  primeira mensagem). Regra do domain que lança `Error` vira 400 com `rule(() => ...)`; para status e campos extras,
  use `ApiError`.
