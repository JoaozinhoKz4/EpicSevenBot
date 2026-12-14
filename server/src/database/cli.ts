// DataSource para a CLI do TypeORM:
//   npm run migration:generate -w server -- src/database/migrations/Nome
//   npm run migration:run -w server
import { createDataSource } from "./data-source.js";

export default createDataSource();
