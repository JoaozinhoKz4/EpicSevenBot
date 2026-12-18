# Padrões de código

Guia do que se espera em código novo. As etapas 5 a 9 do plano de padronização migram o código antigo.

## Frontend (client/)

### Estilo
- **Nada de `style={{...}}` inline.** O ESLint (`npm run lint`) avisa e, a partir da etapa 6, barra no CI.
  A única exceção é `src/ui/ProgressBar.tsx`, que recebe a largura da barra calculada em tempo de execução.
- Cores, espaçamentos, raios e fontes vêm de `src/ui/tokens.css` (`var(--space-2)`, `var(--accent)`...).
  Não use valores soltos (`#6aa8ff`, `12px`) se existir um token para isso.
- Componentes novos usam **CSS Modules** (`Componente.module.css`, importado como `styles`), junto do componente.
  Os CSS globais por aba (`draft.css`, `gvg.css`...) são legado e somem conforme as telas migram (etapa 8).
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

Telas usam esses componentes em vez de `<button>`, `<select>` e `<dialog>` soltos (a migração das telas antigas é a
etapa 8). Para ajustar um componente numa tela, passe `className` com uma classe da tela; não crie variações
copiando o componente.

### Dados (src/api)
- Nenhuma tela chama `fetch` direto: as rotas ficam em `src/api/` (`gearApi`, `rtaApi`, `gvgApi`, `authApi`...),
  uma função por rota, e o cliente (`src/api/client.ts`) cuida do JSON, dos cabeçalhos e dos erros.
- Erro de API sempre chega como `ApiError` (`message` com o texto do servidor e `status`; 0 = sem conexão).
- Contratos compartilhados com o server ficam em `shared/api.d.ts` (só tipos). O server declara o retorno do
  controller com eles e o client lê com os mesmos tipos. Rota nova ou alterada: atualize o contrato.

### Tipos
- TypeScript com `strict: false` por enquanto; `strict: true` entra no fim da etapa 8.
