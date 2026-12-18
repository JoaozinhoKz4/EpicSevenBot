# Padrões de código

Guia do que se espera em código novo. As etapas 5 a 9 do plano de padronização migram o código antigo.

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
