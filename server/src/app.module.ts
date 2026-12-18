import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import { dataSourceOptions } from "./database/data-source.js";
import { AccessGuard, FlushInterceptor, UserContextMiddleware } from "./common/auth.js";
import { ErrorFilter } from "./common/errors.js";
import { validationPipe } from "./common/validation.js";
import { UserStateService } from "./common/user-state.service.js";
import { AdminController } from "./modules/admin.js";
import { ArenaController } from "./modules/arena.js";
import { AuthController, AuthService } from "./modules/auth.js";
import { CatalogController, DataUpdateController } from "./modules/catalog.js";
import { GearController, GearService } from "./modules/gear.js";
import { GvgController } from "./modules/gvg.js";
import { HistoryController } from "./modules/history.js";
import { MetricsService } from "./modules/metrics.js";
import { PriorityController } from "./modules/priority.js";
import { RtaController, RtaService } from "./modules/rta.js";
import { ShareController } from "./modules/share.js";

@Module({
  imports: [
    // As migrations rodam sozinhas na subida (src/database/migrations).
    TypeOrmModule.forRootAsync({ useFactory: () => ({ ...dataSourceOptions(), migrationsRun: true }) }),
  ],
  controllers: [
    AuthController,
    AdminController,
    CatalogController,
    DataUpdateController,
    GearController,
    HistoryController,
    RtaController,
    PriorityController,
    GvgController,
    ArenaController,
    ShareController,
  ],
  providers: [
    UserStateService,
    AuthService,
    MetricsService,
    GearService,
    RtaService,
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_INTERCEPTOR, useClass: FlushInterceptor },
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_PIPE, useValue: validationPipe },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(UserContextMiddleware).forRoutes("*");
  }
}
