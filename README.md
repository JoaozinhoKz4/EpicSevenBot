# Bot de Builds · Epic Seven

Sugere builds de equipamento a partir do seu `gear.txt` (export do Fribbels/scanner),
usando como alvo as builds equipadas do Samuh (epicseven.takinhaflix.com/samuh).

## Como usar

1. Dê dois cliques em `iniciar.bat` (na primeira vez ele cria o ambiente e baixa os dados).
2. O navegador abre em http://localhost:8777.
3. Arraste o `gear.txt`, adicione os heróis (★ = tem build do Samuh, ✓ = está na sua conta) e clique em **Gerar builds**.

A ordem dos heróis é a prioridade: o primeiro escolhe os itens primeiro e os itens não se repetem.

## Como funciona

- `e7bot/gear.py`: lê o export (nomes do Fribbels ou nomes crus do jogo).
- `e7bot/stats.py`: status finais com a mesma conta do Fribbels (base + bônus + itens + sets).
  Confere com os status de referência do Samuh em 218 de 218 builds completas.
- `e7bot/data.py`: status base dos heróis (dados do Fribbels) e builds do Samuh viram o alvo de cada herói:
  sets, status principal de colar/anel/bota, status finais de referência e bônus de artefato/imprint/EE.
- `e7bot/optimizer.py`: escolhe os melhores itens de cada slot, combina as metades com numpy,
  respeita sets e mínimos e dá nota = % da build de referência (100 = igual ao Samuh).
  Passar do alvo vale menos que chegar nele, então a nota favorece builds equilibradas.
  Se o inventário não fecha os sets da referência, tenta com sets livres e avisa.
- `web/index.html`: página local.

Para atualizar heróis e builds: `POST /api/update-data` (ou apague a pasta `data/`).
