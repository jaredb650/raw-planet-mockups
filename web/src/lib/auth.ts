/**
 * Owner/admin authentication: email + password (see `admin-account.ts`) →
 * signed, httpOnly session cookie (JWT, HS256, 30 days).
 *
 * The session names the admin (`sub`) and carries a fingerprint of the
 * password it was issued for (`pv`). Changing or resetting that password
 * changes the fingerprint, which signs every device out; so does rotating
 * AUTH_SECRET.
 */
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { createHash } from "node:crypto";
import { currentCredentialVersion } from "@/lib/admin-account";
import { safeEqual } from "@/lib/admin-credentials";

export const SESSION_COOKIE = "rp_admin";
const MAX_AGE = 60 * 60 * 24 * 30;

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set in production");
  return createHash("sha256").update(`rp-admin-session:${s ?? "dev-only-insecure-secret-change-me-please-32b"}`).digest();
}

/** Starts a session for an admin whose password was just verified (or just set). */
export async function createAdminSession(email: string, version: string): Promise<void> {
  const token = await new SignJWT({ role: "admin", pv: version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroyAdminSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in admin's email, or null. Rejects sessions issued for a password that has since changed. */
export async function sessionEmail(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  let sub: unknown, pv: unknown;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.role !== "admin") return null;
    ({ sub, pv } = payload);
  } catch {
    return null; // forged, expired, or signed with an old AUTH_SECRET
  }
  if (typeof sub !== "string" || typeof pv !== "string") return null;
  const current = await currentCredentialVersion(sub);
  return current && safeEqual(current, pv) ? sub : null;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  return (await sessionEmail(token)) !== null;
}

/** Email of the admin making this request, or null when signed out. */
export async function currentAdminEmail(): Promise<string | null> {
  return sessionEmail((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function isAdmin(): Promise<boolean> {
  return (await currentAdminEmail()) !== null;
}

/** Use at the top of every admin page, server action and admin API route. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** For route handlers: returns a 401 Response when not signed in, else null. */
export async function adminGuard(): Promise<Response | null> {
  return (await isAdmin()) ? null : Response.json({ error: "Unauthorized" }, { status: 401 });
}
