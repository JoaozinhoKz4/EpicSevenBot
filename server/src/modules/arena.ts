// Arena: defesas que a conta enfrenta e os ataques (Guia de Estratégia do jogo, lutas da conta, ideias da GvG).
import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { addDefense, addRecord, arenaPayload, deleteDefense, deleteRecord } from "../domain/arena/index.js";
import { State } from "../common/auth.js";
import { rule } from "../common/errors.js";
import type { UserState } from "../common/user-state.service.js";
import { MetricsService } from "./metrics.js";

@Controller("api/arena")
export class ArenaController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  get() {
    return arenaPayload();
  }

  @Post("defenses")
  addDefense(@Body() body: any) {
    const def = rule(() => addDefense(body || {}));
    return { ...arenaPayload(), id: def.id };
  }

  @Delete("defenses/:id")
  deleteDefense(@Param("id") id: string) {
    return { ...arenaPayload(), deleted: deleteDefense(id) };
  }

  @Post("records")
  addRecord(@Body() body: any, @State() s: UserState) {
    const record = rule(() => addRecord(body || {}));
    if (record.kind === "luta") this.metrics.track(s.user.id, "team", record.attack);
    return { ...arenaPayload(), record };
  }

  @Delete("records/:id")
  deleteRecord(@Param("id") id: string) {
    return { ...arenaPayload(), deleted: deleteRecord(id) };
  }
}
