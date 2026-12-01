/**
 * Break-glass: manage admin passwords straight in the database, for when the
 * reset email can't be used (email sending down, mailbox lost) or a throwaway
 * login is needed for testing.
 *
 *   npm run admin:password -- alex@rawplanetexperiences.com            # set a real admin's password
 *   npm run admin:password -- --test-login tester@example.com          # temporary login, no ADMIN_EMAILS entry needed
 *   npm run admin:password -- --remove tester@example.com              # delete a stored password / test login
 *   DATABASE_URL="postgres://…" npm run admin:password -- …             # against production
 *
 * It asks for the password (or reads NEW_ADMIN_PASSWORD) and stores only a
 * scrypt hash. Without DATABASE_URL it writes to the local PGlite database, so
 * stop `next dev` first. Test logins also show in Admin → Settings → Account,
 * with a Remove button.
 */
import { createInterface } from "node:readline/promises";
import { eq } from "drizzle-orm";
import { createDb } from "../src/lib/db";
import { settings } from "../src/lib/db/schema";
import {
  ADMIN_AUTH_KEY,
  adminEmails,
  cleanAuthState,
  isAdminEmail,
  MIN_TEST_PASSWORD_LENGTH,
  normalizeEmail,
  passwordProblem,
  withoutAccount,
  withPassword,
  type AdminAuthState,
} from "../src/lib/admin-credentials";

async function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => args.includes(name);
  const testLogin = flag("--test-login");
  const remove = flag("--remove");
  const email = normalizeEmail(args.find((a) => !a.startsWith("--")) ?? adminEmails()[0]!);
  const where = process.env.DATABASE_URL ? "DATABASE_URL" : "local PGlite";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`"${email}" is not an email address.`);

  const db = await createDb();
  const read = async (): Promise<AdminAuthState> => {
    const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, ADMIN_AUTH_KEY)).limit(1);
    return cleanAuthState(row?.value);
  };
  const write = async (value: AdminAuthState) => {
    await db
      .insert(settings)
      .values({ key: ADMIN_AUTH_KEY, value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  };

  if (remove) {
    const state = await read();
    if (!state.accounts[email]) throw new Error(`No stored password for ${email} (${where}).`);
    await write(withoutAccount(state, email));
    console.log(`Removed ${email} (${where}). Anyone signed in with it has been signed out.`);
    process.exit(0);
  }

  if (!testLogin && !isAdminEmail(email)) {
    throw new Error(
      `${email} is not an admin email. Allowed: ${adminEmails().join(", ")} (set ADMIN_EMAILS to change the list), or pass --test-login for a temporary login.`,
    );
  }
  let password = process.env.NEW_ADMIN_PASSWORD ?? "";
  if (!password) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = (await rl.question(`New password for ${email} (typing is visible): `)).trim();
    rl.close();
  }
  const problem = testLogin
    ? password.length < MIN_TEST_PASSWORD_LENGTH
      ? `Use at least ${MIN_TEST_PASSWORD_LENGTH} characters.`
      : null
    : passwordProblem(password);
  if (problem) throw new Error(problem);

  await write(await withPassword(await read(), email, password, { testLogin }));
  console.log(
    testLogin
      ? `Test login ${email} created (${where}). Remove it when done: Admin → Settings → Account, or \`npm run admin:password -- --remove ${email}\`.`
      : `Password set for ${email} (${where}). Sign in at /admin/login.`,
  );
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
