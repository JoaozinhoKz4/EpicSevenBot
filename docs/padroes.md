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

### Componentes
- Componentes base (botão, campo, modal, abas, tooltip, barra de progresso, ícone de herói...) ficam em `src/ui/`
  e são feitos sobre o **Radix UI Primitives**, que dá acessibilidade (teclado, foco, ARIA) sem impor visual.
- Telas usam os componentes de `src/ui/` em vez de `<button>`, `<select>` e `<dialog>` soltos.

### Tipos
- TypeScript com `strict: false` por enquanto; `strict: true` entra no fim da etapa 8.
