/** Apply SQL migrations in ./drizzle to DATABASE_URL (or local PGlite). */
import { buildPoolConfig, createDb } from "../src/lib/db";

async function main() {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool(buildPoolConfig(process.env.DATABASE_URL, { max: 1 }));
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    await pool.end();
  } else {
    await createDb(); // PGlite migrates itself on open
  }
  console.log("Migrations applied.");
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
