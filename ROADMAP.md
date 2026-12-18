# Roadmap

Lista simples do que vem pela frente, em ordem de prioridade dentro de cada bloco. Atualize conforme as coisas
forem entrando.

## Próximas funcionalidades

1. ~~**Recuperação de senha por e-mail**~~ — feito (Fase 1): e-mail opcional com confirmação e link pelo Resend.
2. **Reforja de peças lv85** — simular a reforja (+ valores de reforja nos subs) para o otimizador considerar o gear
   reforjado e sugerir quais peças vale reforjar.
3. **Dano por skill** — fórmulas de dano das skills de cada herói (multiplicadores, escalonamento com vida/defesa/
   velocidade) para comparar builds pelo dano real, e não só pelos atributos.
4. **Heróis novos sem dados** — automatizar a busca dos status base de heróis que o Fribbels ainda não tem (E7GW)
   e avisar na tela quando um herói estiver sem dados.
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
