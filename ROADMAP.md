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
5. **Prioridades: Salão das Provações e Advento** — encontrar fontes de dados e somar à nota de PVE.
6. **Comparar com outras contas/builds** — comparar a build de um herói com a build de referência do Samuh e com o
   próprio histórico, mostrando o que mudou peça a peça.
7. **Sugestão de upgrade de gear** — apontar quais peças do inventário mais melhorariam os heróis prioritários
   (o que enhancer, o que vender).
8. **Exportar/compartilhar build** — link ou imagem de uma build para mandar para outras pessoas.

## Melhorias

- ~~**Segurança das contas**~~ — feito (Fase 1): respostas genéricas na recuperação, limite por IP no banco e senha
  mínima de 8 caracteres (`PASSWORD_MIN`). O cadastro ainda diz se o nome já existe, o que é inevitável.
- **Mais de uma instância do backend:** o estado por conta fica em cache na memória, então hoje só roda uma
  instância. Mover o cache para o banco ou um Redis se precisar escalar.
- **Testes de ponta a ponta:** os da API de contas já existem (Fase 1); faltam gear e testes da interface.
- **Limpeza:** apagar a tabela antiga `app_files` depois de conferir a importação dos dados legados.
- **Celular:** revisar as telas em tela pequena (Draft RTA e GvG principalmente).
