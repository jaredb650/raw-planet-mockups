import type { Pool } from "pg";
import { expect, test, vi } from "vitest";
import { buildPoolConfig, createDb } from "@/lib/db";

// Pool connects lazily, so no database is needed here.
test("pg Pool config disables strict cert chain for hosted poolers and supports local Postgres", async () => {
  const remote = buildPoolConfig("postgresql://u:p@aws-1-us-east-2.pooler.supabase.com:6543/postgres?sslmode=require");
  expect(remote.connectionString).toBe("postgresql://u:p@aws-1-us-east-2.pooler.supabase.com:6543/postgres");
  expect(remote.ssl).toEqual({ rejectUnauthorized: false });

  const local = buildPoolConfig("postgres://u:p@127.0.0.1:5432/x");
  expect(local.ssl).toBe(false);

  vi.stubEnv("DATABASE_URL", "postgres://u:p@127.0.0.1:1/x");
  const { $client } = (await createDb()) as unknown as { $client: Pool };
  expect(typeof $client.query).toBe("function");
  await $client.end();
  vi.unstubAllEnvs();
});
