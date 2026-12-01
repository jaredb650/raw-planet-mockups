import { afterEach, describe, expect, it } from "vitest";
import {
  adminEmails,
  cleanAuthState,
  credentialVersion,
  DEFAULT_ADMIN_EMAIL,
  hashPassword,
  hashResetToken,
  isAdminEmail,
  newResetToken,
  passwordProblem,
  maySignIn,
  verifyPasswordHash,
  withoutAccount,
  withPassword,
} from "@/lib/admin-credentials";

describe("admin emails", () => {
  const before = process.env.ADMIN_EMAILS;
  afterEach(() => {
    if (before === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = before;
  });

  it("defaults to the owner's business mailbox", () => {
    delete process.env.ADMIN_EMAILS;
    expect(adminEmails()).toEqual([DEFAULT_ADMIN_EMAIL]);
    expect(isAdminEmail("  Alex@RawPlanetExperiences.com ")).toBe(true);
    expect(isAdminEmail("someone@example.com")).toBe(false);
  });

  it("reads a comma-separated ADMIN_EMAILS list, ignoring junk and duplicates", () => {
    process.env.ADMIN_EMAILS = "Alex@rawplanetexperiences.com, dev@example.com,, not-an-email, dev@example.com";
    expect(adminEmails()).toEqual(["alex@rawplanetexperiences.com", "dev@example.com"]);
    expect(isAdminEmail("DEV@example.com")).toBe(true);
  });

  it("falls back to the default when ADMIN_EMAILS has nothing usable", () => {
    process.env.ADMIN_EMAILS = " , nope";
    expect(adminEmails()).toEqual([DEFAULT_ADMIN_EMAIL]);
  });
});

describe("passwords", () => {
  it("accepts a reasonable password and refuses short or repetitive ones", () => {
    expect(passwordProblem("correct horse battery")).toBeNull();
    expect(passwordProblem("short")).toMatch(/at least/);
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/repetitive/);
    expect(passwordProblem("x".repeat(201) + "y")).toMatch(/too long/);
  });

  it("hashes with a fresh salt and verifies only the right password", async () => {
    const a = await hashPassword("correct horse battery");
    const b = await hashPassword("correct horse battery");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(a).not.toContain("correct horse");
    expect(await verifyPasswordHash("correct horse battery", a)).toBe(true);
    expect(await verifyPasswordHash("correct horse batterY", a)).toBe(false);
    expect(await verifyPasswordHash("", a)).toBe(false);
  });

  it("rejects malformed or tampered hashes instead of throwing", async () => {
    expect(await verifyPasswordHash("x", "")).toBe(false);
    expect(await verifyPasswordHash("x", "plain$text")).toBe(false);
    expect(await verifyPasswordHash("x", "scrypt$999999999$8$1$c2FsdA$aGFzaA")).toBe(false);
    const good = await hashPassword("correct horse battery");
    const parts = good.split("$");
    parts[5] = Buffer.from("definitely-not-the-key").toString("base64url");
    expect(await verifyPasswordHash("correct horse battery", parts.join("$"))).toBe(false);
  });

  it("changes the credential version whenever the stored hash changes", async () => {
    const one = await hashPassword("correct horse battery");
    const two = await hashPassword("correct horse battery");
    expect(credentialVersion(one)).toBe(credentialVersion(one));
    expect(credentialVersion(one)).not.toBe(credentialVersion(two));
  });
});

describe("reset tokens and stored state", () => {
  it("stores only a hash of the emailed token", () => {
    const { token, tokenHash } = newResetToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(tokenHash).toBe(hashResetToken(token));
    expect(tokenHash).not.toContain(token);
    expect(newResetToken().token).not.toBe(token);
  });

  it("setting a password cancels that email's pending reset link and leaves others alone", async () => {
    const state = cleanAuthState({
      accounts: { "b@x.com": { hash: "h", updatedAt: "t" } },
      resets: { "a@x.com": { tokenHash: "1", expiresAt: 9e15, sentAt: 0 }, "b@x.com": { tokenHash: "2", expiresAt: 9e15, sentAt: 0 } },
    });
    const next = await withPassword(state, "a@x.com", "correct horse battery");
    expect(Object.keys(next.resets)).toEqual(["b@x.com"]);
    expect(next.accounts["b@x.com"]!.hash).toBe("h");
    expect(await verifyPasswordHash("correct horse battery", next.accounts["a@x.com"]!.hash)).toBe(true);
    expect(state.accounts["a@x.com"]).toBeUndefined(); // input not mutated
  });

  it("tolerates an empty or missing settings row", () => {
    expect(cleanAuthState(undefined)).toEqual({ accounts: {}, resets: {} });
    expect(cleanAuthState({})).toEqual({ accounts: {}, resets: {} });
  });
});

describe("test logins", () => {
  it("may sign in without being in ADMIN_EMAILS, and only while the stored account exists", async () => {
    const empty = cleanAuthState(undefined);
    expect(maySignIn(empty, "tester@example.com")).toBe(false);
    const withTest = await withPassword(empty, "tester@example.com", "admin1234", { testLogin: true });
    expect(withTest.accounts["tester@example.com"]!.testLogin).toBe(true);
    expect(maySignIn(withTest, "tester@example.com")).toBe(true);
    expect(maySignIn(withoutAccount(withTest, "tester@example.com"), "tester@example.com")).toBe(false);
  });

  it("an ordinary stored account for an email outside ADMIN_EMAILS does not grant access", async () => {
    const state = await withPassword(cleanAuthState(undefined), "former-admin@example.com", "correct horse battery");
    expect(state.accounts["former-admin@example.com"]!.testLogin).toBeUndefined();
    expect(maySignIn(state, "former-admin@example.com")).toBe(false);
  });

  it("changing a test login's password keeps it a test login", async () => {
    const first = await withPassword(cleanAuthState(undefined), "tester@example.com", "admin1234", { testLogin: true });
    const second = await withPassword(first, "tester@example.com", "another fine passphrase");
    expect(second.accounts["tester@example.com"]!.testLogin).toBe(true);
    expect(await verifyPasswordHash("another fine passphrase", second.accounts["tester@example.com"]!.hash)).toBe(true);
  });
});
