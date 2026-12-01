/**
 * Break-glass: set an admin's password straight in the database, for when the
 * reset email can't be used (email sending down, mailbox lost).
 *
 *   npm run admin:password -- alex@rawplanetexperiences.com
 *   DATABASE_URL="postgres://…" npm run admin:password -- alex@rawplanetexperiences.com
 *
 * It asks for the new password (or reads NEW_ADMIN_PASSWORD), stores only a
 * scrypt hash, and signs that admin out of every device. Without DATABASE_URL
 * it writes to the local PGlite database, so stop `next dev` first.
 */
import { createInterface } from "node:readline/promises";
import { eq } from "drizzle-orm";
import { createDb } from "../src/lib/db";
import { settings } from "../src/lib/db/schema";
import { ADMIN_AUTH_KEY, adminEmails, cleanAuthState, isAdminEmail, normalizeEmail, passwordProblem, withPassword } from "../src/lib/admin-credentials";

async function main() {
  const email = normalizeEmail(process.argv[2] ?? adminEmails()[0]!);
  if (!isAdminEmail(email)) {
    throw new Error(`${email} is not an admin email. Allowed: ${adminEmails().join(", ")} (set ADMIN_EMAILS to change the list).`);
  }
  let password = process.env.NEW_ADMIN_PASSWORD ?? "";
  if (!password) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = (await rl.question(`New password for ${email} (typing is visible): `)).trim();
    rl.close();
  }
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);

  const db = await createDb();
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, ADMIN_AUTH_KEY)).limit(1);
  const value = await withPassword(cleanAuthState(row?.value), email, password);
  await db
    .insert(settings)
    .values({ key: ADMIN_AUTH_KEY, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  console.log(`Password set for ${email} (${process.env.DATABASE_URL ? "DATABASE_URL" : "local PGlite"}). Sign in at /admin/login.`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
