"use server";

import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp, rateLimit } from "@/app/api/_lib/http";
import { adminPasswordResetEmail } from "@/emails/templates/admin";
import { renderEmail } from "@/emails/render";
import { createPasswordReset, hasOwnPassword, resetPasswordWithToken, verifyLogin } from "@/lib/admin-account";
import { RESET_TTL_MINUTES } from "@/lib/admin-credentials";
import { createAdminSession, destroyAdminSession } from "@/lib/auth";
import { integrations, siteUrl } from "@/lib/config";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/send";
import { getBusinessContent } from "@/lib/site-content-db";
import { TURNSTILE_FAILED, verifyTurnstile } from "@/lib/turnstile";

const THROTTLE_KEY = "adminLoginThrottle";
const WINDOW_MS = 15 * 60_000;
const MAX_IP_FAILS = 5;
const MAX_TRACKED_IPS = 500;

type Bucket = { fails: number; first: number };
type ThrottleState = {
  ips: Record<string, Bucket>;
};

export type LoginState = { error?: string; at?: number; email?: string } | null;

function safeNext(next: string): string {
  return next.startsWith("/admin") && !next.startsWith("//") && !next.startsWith("/admin/login") ? next : "/admin";
}

function ipKey(ip: string): string {
  return createHash("sha256")
    .update(`${process.env.AUTH_SECRET ?? "dev"}:${ip}`)
    .digest("hex")
    .slice(0, 16);
}

function prune(state: ThrottleState, now: number): ThrottleState {
  const ips: Record<string, Bucket> = {};
  const entries = Object.entries(state.ips ?? {})
    .filter(([, b]) => b && now - b.first <= WINDOW_MS)
    .slice(-MAX_TRACKED_IPS);
  for (const [k, b] of entries) ips[k] = b;
  return { ips };
}

async function mutateThrottle<T>(fn: (state: ThrottleState, now: number) => { state: ThrottleState; out: T }): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('rp:admin-login-throttle'))`);
    const now = Date.now();
    const [row] = await tx.select({ value: settings.value }).from(settings).where(eq(settings.key, THROTTLE_KEY)).limit(1);
    const current = prune((row?.value as ThrottleState | undefined) ?? { ips: {} }, now);
    const { state, out } = fn(current, now);
    await tx
      .insert(settings)
      .values({ key: THROTTLE_KEY, value: state, updatedAt: new Date(now) })
      .onConflictDoUpdate({ target: settings.key, set: { value: state, updatedAt: new Date(now) } });
    return out;
  });
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const ip = clientIp(await headers());
  const key = ipKey(ip);
  const now = Date.now();

  // Atomically check AND reserve a failed-attempt slot before verifying credentials so concurrent
  // brute-force bursts can't race past MAX_IP_FAILS. Cleared immediately on a valid sign-in.
  const pre = await mutateThrottle<{ blocked: boolean; mins: number; fails: number }>((s, ts) => {
    const prev = s.ips[key];
    if (prev && prev.fails >= MAX_IP_FAILS) {
      const mins = Math.max(1, Math.ceil((prev.first + WINDOW_MS - ts) / 60_000));
      return { state: s, out: { blocked: true, mins, fails: prev.fails } };
    }
    const nextIp: Bucket = prev ? { fails: prev.fails + 1, first: prev.first } : { fails: 1, first: ts };
    return { state: { ips: { ...s.ips, [key]: nextIp } }, out: { blocked: false, mins: 0, fails: nextIp.fails } };
  });

  if (pre.blocked) {
    return { error: `Too many attempts. Take a breather and try again in ${pre.mins} minute${pre.mins === 1 ? "" : "s"}.`, at: now };
  }

  const turnstile = formData.get("cf-turnstile-response");
  if (!(await verifyTurnstile(typeof turnstile === "string" ? turnstile : null, ip, { failClosed: true }))) {
    // Release the tentative failure count on Turnstile check failure so a widget hiccup doesn't lock out the owner.
    await mutateThrottle((s) => {
      const prev = s.ips[key];
      if (!prev) return { state: s, out: undefined };
      const ips = { ...s.ips };
      if (prev.fails <= 1) delete ips[key];
      else ips[key] = { ...prev, fails: prev.fails - 1 };
      return { state: { ips }, out: undefined };
    });
    return { error: TURNSTILE_FAILED, at: now };
  }

  const email = String(formData.get("email") ?? "").slice(0, 254);
  const password = String(formData.get("password") ?? "").slice(0, 1000);
  const account = email && password ? await verifyLogin(email, password) : null;
  if (!account) {
    await new Promise((r) => setTimeout(r, 450));
    const left = MAX_IP_FAILS - pre.fails;
    return {
      // Same message whichever half is wrong, so the form never confirms which emails are admins.
      error: left > 0 ? "That email and password don't match. Check caps lock, or use “Forgot password?”." : "Too many attempts. Try again in 15 minutes.",
      at: Date.now(),
      email, // the form resets after a submit; hand the email back so only the password is retyped
    };
  }

  await mutateThrottle((s) => {
    const ips = { ...s.ips };
    delete ips[key];
    return { state: { ips }, out: undefined };
  });
  await createAdminSession(account.email, account.version);
  redirect(safeNext(String(formData.get("next") ?? "/admin")));
}

export async function logout(): Promise<void> {
  await destroyAdminSession();
  redirect("/admin/login");
}

/* ───────────────────────── Forgot / set password ───────────────────────── */

export type ForgotState = { sent?: boolean; error?: string; at?: number } | null;

/**
 * Emails a one-time reset link when the address is an admin's. The reply is the same either way,
 * so the form never confirms which emails are admins.
 */
export async function requestPasswordReset(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const ip = clientIp(await headers());
  const at = Date.now();
  if (!rateLimit(`admin-reset:${ip}`, { capacity: 5, perMinute: 0.5 })) {
    return { error: "Too many requests. Wait a few minutes and try again.", at };
  }
  const turnstile = formData.get("cf-turnstile-response");
  if (!(await verifyTurnstile(typeof turnstile === "string" ? turnstile : null, ip, { failClosed: true }))) {
    return { error: TURNSTILE_FAILED, at };
  }
  const email = String(formData.get("email") ?? "").trim().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter the email you sign in with.", at };

  // Not a secret, and better than a link that never arrives: without email sending nothing can be delivered.
  if (!integrations.resend() && process.env.NODE_ENV === "production" && process.env.ALLOW_EMAIL_LOG_ONLY !== "1") {
    return { error: "Email sending isn't set up on this site yet, so a reset link can't be sent. Whoever manages the site can add RESEND_API_KEY or run `npm run admin:password`.", at };
  }

  const request = await createPasswordReset(email);
  if (request.status === "created") {
    const firstTime = !(await hasOwnPassword(email));
    const resetUrl = siteUrl(`/admin/login/reset?token=${encodeURIComponent(request.token)}`);
    const business = await getBusinessContent();
    const mail = await renderEmail(adminPasswordResetEmail({ resetUrl, minutes: RESET_TTL_MINUTES, firstTime }), business);
    const res = await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: mail.text, template: "admin-password-reset" });
    if (!res.ok) console.error(`[admin-auth] reset email to ${email} failed: ${res.error}`);
  } else {
    // Keep timing roughly level with the path that sends an email.
    await new Promise((r) => setTimeout(r, 350));
  }
  return { sent: true, at };
}

export type ResetState = { error?: string; at?: number } | null;

/** Spends the emailed link: stores the new password, signs every other device out, and signs this one in. */
export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const at = Date.now();
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  if (password !== String(formData.get("confirm") ?? "")) return { error: "Those two passwords don't match.", at };
  let account: { email: string; version: string };
  try {
    account = await resetPasswordWithToken(token, password);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save that password. Try again.", at };
  }
  // A fresh password clears any sign-in lockout this visitor ran up while guessing the old one.
  const key = ipKey(clientIp(await headers()));
  await mutateThrottle((s) => {
    const ips = { ...s.ips };
    delete ips[key];
    return { state: { ips }, out: undefined };
  });
  await createAdminSession(account.email, account.version);
  redirect("/admin");
}
