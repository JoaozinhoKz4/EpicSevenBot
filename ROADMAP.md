# Roadmap

Lista simples do que vem pela frente, em ordem de prioridade dentro de cada bloco. Atualize conforme as coisas
forem entrando.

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
