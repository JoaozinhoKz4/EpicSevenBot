# Roadmap

O que vem pela frente, em ordem, e o que já foi entregue. Ao fim de cada sessão de trabalho:
- o que foi concluído entra em **Concluído**, com a data e o link do PR;
- as frentes novas entram no fim de **Próximas frentes**, numeradas na ordem em que devem ser feitas.

## Próximas frentes

Em sequência: a de cima é a próxima.

1. **Componente de peça de gear:** o visual da peça (`.hero`, `.build`, `.items`, `.item`, `.set-chip`, `.stat-pill`)
   é usado em várias telas e ainda mora no `client/src/styles/global.css`. Virar um componente com CSS Module
   esvazia boa parte do CSS global.
2. **Mover `BuildsTab` para `components/builds/`**, como as outras abas.
3. **Formatadores num lugar só:** `pct`, `fmtInt` e parecidos estão repetidos em vários `shared.ts`; juntar num
   módulo comum do client.
4. **Tipar as respostas da API** além de login e `/api/meta` (contratos em `shared/api.d.ts`) e, com isso feito,
   ligar o `noImplicitAny` no client.
5. **Telas ainda acima de ~250 linhas:** `ManualGear` (349), `Results` (278) e `GvgTab` (252).

## Concluído

### Sessão de 2026-12-18: padronização e componentização
- Etapa 5, tokens do tema e lint contra estilo inline: [#6](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/6)
- Etapa 6, componentes base em `client/src/ui` (Radix + CSS Modules): [#7](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/7)
- Etapa 7, camada de dados `client/src/api` e contratos em `shared/api.d.ts`: [#8](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/8)
- Etapa 8, telas quebradas em arquivos menores, CSS Modules, modais do Radix e `strict: true`: [#9](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/9)
- Etapa 9, DTOs com class-validator, domain separado do armazenamento, Prettier e ESLint nos dois lados: [#10](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/10)

### Sessão de 2026-12-17: fases 0 a 4 do roadmap
- Fase 0, CI, backup do banco e documentação: [#1](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/1)
- Fase 1, recuperação de senha por e-mail e segurança das contas: [#2](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/2)
- Fase 2, reforja, dano por skill e heróis sem dados: [#3](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/3)
- Fase 3, upgrade de gear, comparar e compartilhar builds: [#4](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/4)
- Fase 4, fontes de PVE (pesquisa) e telas no celular: [#5](https://github.com/JoaozinhoKz4/EpicSevenBot/pull/5)

## Próximas funcionalidades

1. ~~**Recuperação de senha por e-mail**~~ — feito (Fase 1): e-mail opcional com confirmação e link pelo Resend.
2. ~~**Reforja de peças lv85**~~ — feito (Fase 2): opção no otimizador e `GET /api/reforge`. A lista na tela fica
   para a sugestão de upgrade (item 7).
3. ~~**Dano por skill**~~ — feito (Fase 2): multiplicadores do Fribbels, dano em cada build e ordenação por dano.
   Falta o bônus de enhance das skills (não há fonte atualizada) e escolher a defesa do alvo na tela.
4. ~~**Heróis novos sem dados**~~ — feito (Fase 2): busca diária automática e aviso no seletor de heróis.
5. **Prioridades: Salão das Provações e Advento** — pesquisado em 12/2026, **sem fonte de dados**:
   - nenhum site publica estatística de uso desses modos, e o hideoutgacha (fonte de Expedição, Abismo e Caçadas) não tem essas páginas;
   - existem só guias por chefe (Game8, GamePress, vídeos de top 100), como na Provação das Constelações;
   - o caminho possível é uma lista curada à mão, como em `server/src/domain/pve/constellation.ts`. No Salão, o chefe muda a cada
     poucas semanas, então a lista precisaria de alguém para manter. Fica parado até decidirmos se vale.
6. ~~**Comparar com outras contas/builds**~~ — feito (Fase 3): botão Comparar (referência do Samuh e build anterior).
7. ~~**Sugestão de upgrade de gear**~~ — feito (Fase 3): aprimorar, reforjar e vender, na aba Prioridades.
8. ~~**Exportar/compartilhar build**~~ — feito (Fase 3): link público só de leitura e imagem PNG.

## Melhorias

- ~~**Segurança das contas**~~ — feito (Fase 1): respostas genéricas na recuperação, limite por IP no banco e senha
  mínima de 8 caracteres (`PASSWORD_MIN`). O cadastro ainda diz se o nome já existe, o que é inevitável.
- **Mais de uma instância do backend:** o estado por conta fica em cache na memória, então hoje só roda uma
  instância. Mover o cache para o banco ou um Redis se precisar escalar.
- **Testes de ponta a ponta:** os da API de contas já existem (Fase 1); faltam gear e testes da interface.
- **Limpeza:** apagar a tabela antiga `app_files` depois de conferir a importação dos dados legados.
- **Celular:** primeira revisão feita (Fase 4) só pelo CSS: tabela do histórico de drafts com rolagem, grade de heróis
  e filtros da GvG mais compactos. Falta conferir num aparelho de verdade.
