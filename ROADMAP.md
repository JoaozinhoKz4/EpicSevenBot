# Roadmap

Lista simples do que vem pela frente, em ordem de prioridade dentro de cada bloco. Atualize conforme as coisas
forem entrando.

## Próximas funcionalidades

1. **Recuperação de senha por e-mail** — e-mail opcional na conta (com confirmação) e envio do link de
   redefinição; a pergunta sobre o gear e o link do admin continuam como alternativas.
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

- **Segurança das contas:** a tela de recuperação diz se a conta existe (assim como o cadastro); avaliar respostas
  genéricas. O limite por IP fica em memória e zera ao reiniciar o backend; levar para o banco se houver mais de
  uma instância. Avaliar exigir senha mais forte (hoje, 4 caracteres).
- **Mais de uma instância do backend:** o estado por conta fica em cache na memória, então hoje só roda uma
  instância. Mover o cache para o banco ou um Redis se precisar escalar.
- **Testes de ponta a ponta:** testes da API com um Postgres de teste (cadastro, login, gear, recuperação de senha)
  e alguns testes da interface.
- **CI no GitHub:** rodar `npm run typecheck`, `npm test` e o build a cada push.
- **Backup do banco:** rotina de backup do Postgres (pg_dump) no docker-compose e instruções de restauração.
- **README:** a seção da aba Builds ainda fala em Express; atualizar para NestJS e separar o README em partes
  (uso, deploy, desenvolvimento).
- **Limpeza:** apagar a tabela antiga `app_files` depois de conferir a importação dos dados legados.
- **Celular:** revisar as telas em tela pequena (Draft RTA e GvG principalmente).
