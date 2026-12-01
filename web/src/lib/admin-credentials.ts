/**
 * Pure helpers for the admin account: who may sign in, password hashing and
 * reset tokens. No database access here, so it is unit-testable; storage lives
 * in `admin-account.ts`.
 */
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const scrypt = (password: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))));

/** Used when ADMIN_EMAILS is not set: the owner's business mailbox. */
export const DEFAULT_ADMIN_EMAIL = "alex@rawplanetexperiences.com";

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 200;
/** Test logins (scripts/admin-password.ts --test-login) may be shorter; they are meant to be deleted after testing. */
export const MIN_TEST_PASSWORD_LENGTH = 8;
export const RESET_TTL_MINUTES = 60;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Emails allowed into the admin. ADMIN_EMAILS is a comma-separated list
 * ("alex@…, jared@…"); without it only the owner's business address works.
 */
export function adminEmails(): string[] {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  return list.length ? [...new Set(list)] : [DEFAULT_ADMIN_EMAIL];
}

export function isAdminEmail(raw: string): boolean {
  return adminEmails().includes(normalizeEmail(raw));
}

/** Returns a message when the password is not acceptable, else null. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return "That password is too long.";
  if (/^(.)\1+$/.test(password)) return "Pick something less repetitive.";
  return null;
}

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

/** scrypt, stored as `scrypt$N$r$p$salt$hash` (base64url parts). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P });
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPasswordHash(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const cost = { N: Number(n), r: Number(r), p: Number(p) };
  // Refuse absurd parameters instead of letting a corrupted row burn CPU.
  if (!Number.isInteger(cost.N) || cost.N < 1024 || cost.N > 1 << 17 || cost.r !== R || cost.p !== P) return false;
  const expected = Buffer.from(hash, "base64url");
  try {
    const actual = await scrypt(password, Buffer.from(salt, "base64url"), expected.length, cost);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** Constant-time string compare (both sides hashed first, so length does not leak). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

export function newResetToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashResetToken(token) };
}

/** Only the hash is stored, so a database leak does not hand out working reset links. */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(`rp-admin-reset:${token}`).digest("hex");
}

/** Short fingerprint of the current credential; sessions carry it, so changing the password signs every device out. */
export function credentialVersion(material: string): string {
  return createHash("sha256").update(`rp-admin-pv:${material}`).digest("hex").slice(0, 24);
}

/* ───────────── stored shape (settings row "adminAuth"), shared with scripts/admin-password.ts ───────────── */

export const ADMIN_AUTH_KEY = "adminAuth";

/**
 * `testLogin` marks an account made with `npm run admin:password -- --test-login`: it may sign in without being in
 * ADMIN_EMAILS, never receives reset emails (the address need not be a real mailbox), and is removed from
 * Admin → Settings → Account or with `--remove`.
 */
export type AdminAccount = { hash: string; updatedAt: string; testLogin?: boolean };
export type AdminReset = { tokenHash: string; expiresAt: number; sentAt: number };
export type AdminAuthState = { accounts: Record<string, AdminAccount>; resets: Record<string, AdminReset> };

export function cleanAuthState(raw: unknown): AdminAuthState {
  const v = (raw ?? {}) as Partial<AdminAuthState>;
  return { accounts: { ...(v.accounts ?? {}) }, resets: { ...(v.resets ?? {}) } };
}

/** New state with this email's password replaced and any pending reset link for it cancelled. A test login stays a test login. */
export async function withPassword(state: AdminAuthState, email: string, password: string, opts: { testLogin?: boolean } = {}): Promise<AdminAuthState> {
  const testLogin = opts.testLogin || state.accounts[email]?.testLogin === true;
  const account: AdminAccount = { hash: await hashPassword(password), updatedAt: new Date().toISOString(), ...(testLogin ? { testLogin: true } : {}) };
  const accounts = { ...state.accounts, [email]: account };
  const resets = { ...state.resets };
  delete resets[email];
  return { accounts, resets };
}

/** New state without this email's stored password (and without any pending reset link for it). */
export function withoutAccount(state: AdminAuthState, email: string): AdminAuthState {
  const accounts = { ...state.accounts };
  const resets = { ...state.resets };
  delete accounts[email];
  delete resets[email];
  return { accounts, resets };
}

/** May this email hold an admin session at all? Listed in ADMIN_EMAILS, or a stored test login. */
export function maySignIn(state: AdminAuthState, email: string): boolean {
  return isAdminEmail(email) || state.accounts[email]?.testLogin === true;
}
