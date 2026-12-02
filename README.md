# Bot de Builds · Epic Seven

Sugere builds de equipamento a partir do seu `gear.txt` (export do Fribbels/scanner),
usando como alvo as builds equipadas do Samuh (epicseven.takinhaflix.com/samuh).

Stack: backend em Node (Express) e frontend em React (Vite).

## Como usar

Precisa do Node 20 ou mais novo.

- Uso normal: dê dois cliques em `iniciar.bat`. Ele instala as dependências na primeira vez,
  gera o frontend e abre http://localhost:8777.
- Desenvolvimento: `npm install` e depois `npm run dev`. O backend sobe na porta 8777 e o React
  (com recarga automática) em http://localhost:5173.
- Testes: `npm test`.

Na página: arraste o `gear.txt`, clique nos heróis (✓ = está na sua conta, ★ = tem build do Samuh),
ajuste o alvo se quiser e clique em **Gerar builds**. A ordem dos heróis é a prioridade: o primeiro
escolhe os itens primeiro e os itens não se repetem.

## Estrutura

- `server/src/gear.js`: lê o export (nomes do Fribbels ou nomes crus do jogo).
- `server/src/stats.js`: status finais com a mesma conta do Fribbels (base + bônus + itens + sets).
  O teste confere com os status de referência do Samuh em todas as builds completas dele.
- `server/src/data.js`: status base dos heróis (dados do Fribbels) e builds do Samuh viram o alvo de
  cada herói: sets, status principal de colar/anel/botas, status finais e bônus de artefato/imprint/EE.
  Os dados são baixados para `data/` na primeira execução.
- `server/src/optimizer.js`: escolhe os melhores itens de cada slot, combina as metades,
  respeita sets e mínimos e dá nota = % da build de referência (100 = igual ao Samuh).
  Se o inventário não fecha os sets da referência, tenta com sets livres e avisa.
- `server/src/index.js`: API (`/api/gear`, `/api/heroes`, `/api/target/:code`, `/api/optimize`,
  `/api/update-data`) e, em produção, serve o build do React.
- `client/`: frontend React.

Para atualizar heróis e builds do Samuh: `POST /api/update-data` ou apague os arquivos em `data/`.
