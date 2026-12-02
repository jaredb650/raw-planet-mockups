/**
 * Database client.
 *
 * - Production / staging: set DATABASE_URL (Supabase, Neon, RDS… any Postgres).
 *   Uses `node-postgres` (`pg.Pool`) rather than `postgres.js` so queries are
 *   never pipelined over Supabase's Supavisor transaction pooler (:6543), which
 *   otherwise hangs concurrent `Promise.all` queries in `ClientRead`.
 * - Local dev: no DATABASE_URL → embedded PGlite (real Postgres compiled to WASM)
 *   persisted under ./.data/pglite, migrated automatically on first use.
 */
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;
/** Transaction handle (same query API as `db`). */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

type GlobalDb = { __rpDb?: Promise<DB> };
const g = globalThis as unknown as GlobalDb;

/**
 * Builds a `pg.PoolConfig` compatible with Supabase Supavisor (self-signed
 * pooler cert chain) as well as Neon, RDS, and local Postgres.
 */
export function buildPoolConfig(url: string, opts: { max?: number } = {}): PoolConfig {
  const u = new URL(url);
  const sslMode = u.searchParams.get("sslmode");
  u.searchParams.delete("sslmode");
  const isLocal = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "::1";
  const ssl: PoolConfig["ssl"] =
    sslMode === "disable" || (isLocal && !sslMode)
      ? false
      : sslMode === "verify-full"
        ? true
        : { rejectUnauthorized: false };
  return {
    connectionString: u.toString(),
    ssl,
    max: opts.max ?? Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  };
}

async function create(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool(buildPoolConfig(url));
    return drizzlePg(pool, { schema });
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE_IN_PROD !== "1") {
    throw new Error("DATABASE_URL is not configured in production.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzleLite } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = process.env.PGLITE_DIR ?? ".data/pglite";
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const lite = drizzleLite(client, { schema });
  await migrate(lite, { migrationsFolder: "drizzle" });
  // The query-builder API is identical; only the driver differs.
  return lite as unknown as DB;
}

/** Exposed for scripts (seed, migrate) that run outside Next. */
export const createDb = create;

/** Lazily-initialised shared DB handle (survives dev hot reloads). */
export function getDb(): Promise<DB> {
  if (!g.__rpDb) {
    g.__rpDb = create().catch((err) => {
      g.__rpDb = undefined;
      throw err;
    });
  }
  return g.__rpDb;
}

export { schema };
