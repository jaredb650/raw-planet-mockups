/**
 * Admin accounts: an email + password per person, stored hashed in the
 * `settings` table (no migration needed), with emailed reset links.
 *
 * - Who may sign in: ADMIN_EMAILS (default: the owner's business mailbox).
 * - First sign-in: an email with no password yet accepts ADMIN_PASSWORD (the
 *   old shared password) so the admin is reachable right after deploy. Setting
 *   a real password, from the reset email or Settings, retires that for good.
 * - Forgot it: /admin/login/forgot emails a single-use link, valid one hour.
 *   If email is down too, `npm run admin:password` sets one straight in the database.
 * - Changing a password signs that person out everywhere (see credentialVersion).
 */
import "server-only";
import { cache } from "react";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import {
  ADMIN_AUTH_KEY as KEY,
  cleanAuthState as clean,
  credentialVersion,
  hashResetToken,
  isAdminEmail,
  maySignIn,
  newResetToken,
  normalizeEmail,
  passwordProblem,
  RESET_TTL_MINUTES,
  safeEqual,
  verifyPasswordHash,
  withoutAccount,
  withPassword as writePassword,
  type AdminAuthState as AuthState,
} from "./admin-credentials";

const RESET_COOLDOWN_MS = 60_000;

async function readState(): Promise<AuthState> {
  const db = await getDb();
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
  return clean(row?.value);
}

/** One read per request, however many pages, layouts and actions ask "is this the admin?". */
const readStateCached = cache(readState);

async function mutate<T>(fn: (state: AuthState, now: number) => Promise<{ state?: AuthState; out: T }> | { state?: AuthState; out: T }): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('rp:admin-auth'))`);
    const now = Date.now();
    const [row] = await tx.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
    const current = clean(row?.value);
    for (const [email, r] of Object.entries(current.resets)) if (r.expiresAt <= now) delete current.resets[email];
    const { state, out } = await fn(current, now);
    if (state) {
      await tx
        .insert(settings)
        .values({ key: KEY, value: state, updatedAt: new Date(now) })
        .onConflictDoUpdate({ target: settings.key, set: { value: state, updatedAt: new Date(now) } });
    }
    return out;
  });
}

/** The shared first-sign-in password: ADMIN_PASSWORD, or "rawplanet" outside production. */
function bootstrapPassword(): string {
  return process.env.ADMIN_PASSWORD ?? (process.env.NODE_ENV !== "production" ? "rawplanet" : "");
}

function versionFor(state: AuthState, email: string): string | null {
  const account = state.accounts[email];
  if (account) return credentialVersion(account.hash);
  const boot = bootstrapPassword();
  return boot ? credentialVersion(`bootstrap:${boot}`) : null;
}

/** Fingerprint a session must carry to still count as signed in; null when this email cannot sign in at all. */
export async function currentCredentialVersion(rawEmail: string): Promise<string | null> {
  const email = normalizeEmail(rawEmail);
  const state = await readStateCached();
  return maySignIn(state, email) ? versionFor(state, email) : null;
}

export async function hasOwnPassword(rawEmail: string): Promise<boolean> {
  return Boolean((await readStateCached()).accounts[normalizeEmail(rawEmail)]);
}

/** Checks email + password. Returns the credential version to put in the session, or null. */
export async function verifyLogin(rawEmail: string, password: string): Promise<{ email: string; version: string } | null> {
  const email = normalizeEmail(rawEmail);
  const state = await readState();
  const account = state.accounts[email];
  const allowed = maySignIn(state, email);
  let ok: boolean;
  if (account) {
    ok = await verifyPasswordHash(password, account.hash);
  } else {
    const boot = bootstrapPassword();
    ok = Boolean(boot) && safeEqual(password, boot);
  }
  if (!allowed || !ok || !password) return null;
  const version = versionFor(state, email);
  return version ? { email, version } : null;
}

/** Signed-in password change (Settings → Account). Throws a readable Error when refused. */
export async function changePassword(rawEmail: string, current: string, next: string): Promise<{ version: string }> {
  const email = normalizeEmail(rawEmail);
  if (!(await verifyLogin(email, current))) throw new Error("Your current password isn't right.");
  const problem = passwordProblem(next);
  if (problem) throw new Error(problem);
  if (current === next) throw new Error("That's the password you already have.");
  return mutate(async (state) => {
    const updated = await writePassword(state, email, next);
    return { state: updated, out: { version: versionFor(updated, email)! } };
  });
}

export type ResetRequest = { status: "created"; token: string } | { status: "cooldown" } | { status: "not-admin" };

/** Issues a reset link token for an admin email (one live link per email, one request a minute). */
export async function createPasswordReset(rawEmail: string): Promise<ResetRequest> {
  const email = normalizeEmail(rawEmail);
  if (!isAdminEmail(email)) return { status: "not-admin" };
  return mutate<ResetRequest>((state, now) => {
    const last = state.resets[email];
    if (last && now - last.sentAt < RESET_COOLDOWN_MS) return { out: { status: "cooldown" } };
    const { token, tokenHash } = newResetToken();
    const resets = { ...state.resets, [email]: { tokenHash, expiresAt: now + RESET_TTL_MINUTES * 60_000, sentAt: now } };
    return { state: { ...state, resets }, out: { status: "created", token } };
  });
}

function emailForToken(state: AuthState, token: string, now: number): string | null {
  if (!token || token.length > 200) return null;
  const tokenHash = hashResetToken(token);
  for (const [email, r] of Object.entries(state.resets)) {
    if (r.expiresAt > now && safeEqual(r.tokenHash, tokenHash) && isAdminEmail(email)) return email;
  }
  return null;
}

/** Which admin a reset link belongs to, or null when it is unknown, used or expired. */
export async function emailForResetToken(token: string): Promise<string | null> {
  return emailForToken(await readState(), token, Date.now());
}

/** Spends a reset link and stores the new password. Throws a readable Error when refused. */
export async function resetPasswordWithToken(token: string, next: string): Promise<{ email: string; version: string }> {
  const problem = passwordProblem(next);
  if (problem) throw new Error(problem);
  return mutate(async (state, now) => {
    const email = emailForToken(state, token, now);
    if (!email) throw new Error("This reset link has expired or was already used. Ask for a new one.");
    const updated = await writePassword(state, email, next);
    return { state: updated, out: { email, version: versionFor(updated, email)! } };
  });
}


/** Test logins currently stored (made with `npm run admin:password -- --test-login`). */
export async function listTestLogins(): Promise<string[]> {
  const state = await readStateCached();
  return Object.entries(state.accounts)
    .filter(([, account]) => account.testLogin === true)
    .map(([email]) => email)
    .sort();
}

/** Deletes a test login; anyone signed in with it is signed out at once. Real admin accounts are left alone. */
export async function removeTestLogin(rawEmail: string): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  return mutate((state) => {
    if (state.accounts[email]?.testLogin !== true) return { out: false };
    return { state: withoutAccount(state, email), out: true };
  });
}
