// Baixa os dados externos que o backend e os testes usam (herodata do Fribbels, builds do Samuh, artefatos)
// para DATA_DIR, se ainda não estiverem lá. O backend faz isso sozinho ao subir; este script serve para o CI
// e para preparar a máquina antes de rodar `npm test`.
import { ensureData } from "../domain/data.js";

await ensureData();
console.log("Dados prontos.");
