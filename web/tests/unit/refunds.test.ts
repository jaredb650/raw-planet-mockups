import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { getDb, type DB } from "@/lib/db";
import { bookings, customers, experiences, refunds, refundStripeIdConflict } from "@/lib/db/schema";

const dir = mkdtempSync(path.join(tmpdir(), "rp-refunds-"));
let db: DB;
let bookingId: string;

beforeAll(async () => {
  process.env.PGLITE_DIR = dir;
  db = await getDb();
  const [e] = await db
    .insert(experiences)
    .values({ slug: "exp", name: "exp", shortName: "exp", theme: "production", resourceGroup: "exp", durationOptions: [{ minutes: 120, priceCents: 10000 }], schedule: {} } as typeof experiences.$inferInsert)
    .returning({ id: experiences.id });
  const [c] = await db.insert(customers).values({ email: "guest@example.com", name: "Test Guest" }).returning();
  const startAt = new Date("2026-11-04T15:00:00Z");
  const [b] = await db
    .insert(bookings)
    .values({
      code: "RP-REFUND",
      experienceId: e.id,
      customerId: c.id,
      status: "cancelled",
      source: "direct",
      startAt,
      endAt: new Date(startAt.getTime() + 2 * 3_600_000),
      durationMinutes: 120,
      guests: 1,
      resourceGroup: "exp",
      contactName: c.name,
      contactEmail: c.email,
      manageToken: "tok",
    } as typeof bookings.$inferInsert)
    .returning({ id: bookings.id });
  bookingId = b.id;
}, 60_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(async () => {
  await db.delete(refunds);
});

const rows = () => db.select().from(refunds).where(eq(refunds.bookingId, bookingId));

describe("recording a refund", () => {
  test("the same Stripe refund is stored once, however often it is reported", async () => {
    const row = { bookingId, amountCents: 5000, reason: "Cancelled", stripeRefundId: "re_123" };
    const first = await db.insert(refunds).values(row).onConflictDoNothing(refundStripeIdConflict).returning({ id: refunds.id });
    const again = await db.insert(refunds).values(row).onConflictDoNothing(refundStripeIdConflict).returning({ id: refunds.id });
    expect(first).toHaveLength(1);
    expect(again).toHaveLength(0);
    expect(await rows()).toHaveLength(1);
  });

  test("refunds with no Stripe id (gift card, test checkout) are each kept", async () => {
    const row = { bookingId, amountCents: 2500, reason: "Gift card", stripeRefundId: null };
    await db.insert(refunds).values(row).onConflictDoNothing(refundStripeIdConflict);
    await db.insert(refunds).values(row).onConflictDoNothing(refundStripeIdConflict);
    expect(await rows()).toHaveLength(2);
  });

  // The unique index is partial, so Postgres refuses a conflict target that leaves its condition out.
  test("the bare column is not a usable conflict target", async () => {
    const insert = db
      .insert(refunds)
      .values({ bookingId, amountCents: 5000, reason: "Cancelled", stripeRefundId: "re_456" })
      .onConflictDoNothing({ target: refunds.stripeRefundId });
    await expect(insert).rejects.toThrow();
  });
});
