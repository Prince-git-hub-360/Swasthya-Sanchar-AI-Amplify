import pg from "pg";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";

let poolPromise: Promise<pg.Pool> | null = null;

/**
 * Lazy-initializes a PostgreSQL pool connected to Amplify Gen 3 Managed Postgres
 * (deployed) or the local Docker stack (`aws amplifygen3 local run`).
 */
export async function getDbPool(): Promise<pg.Pool> {
  if (!poolPromise) {
    poolPromise = (async () => {
      const connector = createDatabaseConnector();
      const config = await connector.pgConfig();
      const pool = new pg.Pool(config);
      return pool;
    })();
  }
  return poolPromise;
}

export async function dbQuery<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<pg.QueryResult<T>> {
  const pool = await getDbPool();
  return pool.query<T>(text, params);
}
