// Histórico de builds da conta: cada gear.txt enviado (ou ajuste) vira uma foto datada.
import { BadRequestException, Controller, Delete, Get, NotFoundException, Param, Post, Req } from "@nestjs/common";
import { deleteSnapshot, heroHistory, heroMenu, listSnapshots, recordUpload } from "../domain/history.js";
import { type AppRequest, State } from "../common/auth.js";
import { rule } from "../common/errors.js";
import type { UserState } from "../common/user-state.service.js";

@Controller("api/history")
export class HistoryController {
  @Get()
  list(@State() s: UserState) {
    return { snapshots: listSnapshots(s.user.key).slice().reverse(), heroes: heroMenu(s.user.key) };
  }

  @Get("hero/:id")
  hero(@Param("id") id: string, @State() s: UserState) {
    const h = heroHistory(s.user.key, id);
    if (!h) throw new NotFoundException("Esse herói não aparece no seu histórico.");
    return h;
  }

  // Gear.txt antigo: entra no histórico com a data informada, sem trocar o gear atual.
  @Post("import")
  import(@Req() req: AppRequest, @State() s: UserState) {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new BadRequestException("Envie o arquivo gear.txt.");
    const date = Number(req.get("X-File-Date")) || Date.now();
    const file = decodeURIComponent(String(req.get("X-File-Name") || "gear.txt")).slice(0, 200);
    return rule(() => recordUpload(s.user.key, req.body, { file, date, kind: "import" }), "Não consegui ler o arquivo: ");
  }

  @Delete(":id")
  remove(@Param("id") id: string, @State() s: UserState) {
    deleteSnapshot(s.user.key, id);
    return { ok: true };
  }
}
