// Dados da aba GvG: relatório (defesas, ataques), notas da conta, estado do Sync e a lista de heróis.
// A tela só lê daqui e chama as ações (recarregar, Sync, buscar uma defesa pelos nomes).
import { useCallback, useEffect, useMemo, useState } from "react";
import { catalogApi, gvgApi } from "../../api";
import { applyMeta } from "../draft/draftLogic";
import { codesOf } from "./shared";

export function useGvgData() {
  const [data, setData] = useState<any>(null);
  const [notes, setNotes] = useState<any[]>([]);
  const [sync, setSync] = useState<any>(null);
  const [allHeroes, setAllHeroes] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupErr, setLookupErr] = useState("");

  const applyPayload = useCallback((p) => {
    const { notes: n, sync: s, ...rest } = p;
    setData(rest);
    setNotes(n || []);
    if (s) setSync(s);
  }, []);
  // Recarrega o relatório (na abertura e quando o Sync termina).
  const reload = useCallback(
    () =>
      gvgApi
        .get()
        .then(applyPayload)
        .catch((e: any) => setError(e.message)),
    [applyPayload],
  );

  useEffect(() => {
    reload();
    catalogApi
      .heroes()
      .then(setAllHeroes)
      .catch(() => {});
  }, [reload]);

  // Enquanto o Sync roda, acompanha o progresso; ao terminar, recarrega os dados.
  useEffect(() => {
    if (!sync?.running) return undefined;
    const t = setInterval(async () => {
      try {
        const s = await gvgApi.syncStatus();
        setSync(s);
        if (!s.running) {
          clearInterval(t);
          reload();
          catalogApi
            .meta()
            .then(applyMeta)
            .catch(() => {}); // tipos novos que o Sync trouxe
        }
      } catch {
        /* tenta de novo */
      }
    }, 1500);
    return () => clearInterval(t);
  }, [sync?.running, reload]);

  async function startSync() {
    try {
      const r = await gvgApi.startSync();
      setSync(r.status);
    } catch (e: any) {
      setSync({ running: false, error: e.message });
    }
  }

  /** Busca (ou cria) a defesa com esses heróis; devolve o id dela quando achar. */
  async function lookup(names): Promise<string | null> {
    setLookingUp(true);
    setLookupErr("");
    try {
      const r = await gvgApi.lookup(names);
      applyPayload(r);
      return r.id || null;
    } catch (e: any) {
      setLookupErr(e.message);
      return null;
    } finally {
      setLookingUp(false);
    }
  }

  // Heróis para os filtros: todos do jogo, com os que aparecem em defesas primeiro.
  const pickHeroes = useMemo(() => {
    const count = new Map();
    for (const d of data?.defenses || []) for (const c of codesOf(d.heroes)) count.set(c, (count.get(c) || 0) + 1);
    return allHeroes.map((h) => ({ code: h.code, name: h.name, inGvg: count.get(h.code) || 0 }));
  }, [allHeroes, data]);
  const heroesByCode = useMemo(() => new Map(allHeroes.map((h) => [h.code, { code: h.code, name: h.name }])), [allHeroes]);

  return {
    data,
    notes,
    setNotes,
    sync,
    error,
    startSync,
    lookup,
    lookingUp,
    lookupErr,
    clearLookupErr: () => setLookupErr(""),
    pickHeroes,
    heroesByCode,
  };
}
