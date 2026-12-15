import { beforeAll, describe, expect, it } from "vitest";
import { averageVelocity, burndownSeries, rankBetween, sumPoints } from "@/lib/sprint-math";
import { dayKey, fmtMoney, isOverdue, parseDateInput, taskKey, toDateInput } from "@/lib/format";

describe("ranking", () => {
  it("places a task between its neighbours", () => {
    expect(rankBetween(10, 20)).toBe(15);
    expect(rankBetween(null, 20)).toBeLessThan(20);
    expect(rankBetween(10, null)).toBeGreaterThan(10);
    expect(rankBetween(null, null)).toBeGreaterThan(0);
  });
});

describe("burndown", () => {
  const series = burndownSeries("2026-12-01", "2026-12-05", 20, [{ day: "2026-12-01", remainingPoints: 20 }, { day: "2026-12-03", remainingPoints: 12 }], "2026-12-04");

  it("has one point per day with a straight ideal line to zero", () => {
    expect(series.map((p) => p.day)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(series.map((p) => p.ideal)).toEqual([20, 15, 10, 5, 0]);
  });

  it("carries the last snapshot forward and leaves future days empty", () => {
    expect(series.map((p) => p.remaining)).toEqual([20, 20, 12, 12, null]);
  });

  it("handles a one-day sprint and reversed dates", () => {
    expect(burndownSeries("2026-12-01", "2026-12-01", 8, [], "2026-12-01")).toEqual([{ day: "2026-12-01", ideal: 8, remaining: 8 }]);
    expect(burndownSeries("2026-12-05", "2026-12-01", 8, [], "2026-12-01")).toEqual([]);
  });
});

describe("points", () => {
  it("sums story points, ignoring unestimated tasks", () => {
    expect(sumPoints([{ storyPoints: 3 }, { storyPoints: null }, { storyPoints: 5 }])).toBe(8);
  });
  it("averages velocity to one decimal", () => {
    expect(averageVelocity([10, 13, 12])).toBe(11.7);
    expect(averageVelocity([])).toBe(0);
  });
});

describe("dates and formatting", () => {
  it("round-trips date inputs", () => {
    expect(toDateInput(parseDateInput("2026-12-17"))).toBe("2026-12-17");
    expect(parseDateInput("")).toBeNull();
    expect(parseDateInput("nonsense")).toBeNull();
  });

  it("flags overdue only for unfinished tasks before today", () => {
    const today = dayKey(new Date(), "Asia/Kolkata");
    expect(isOverdue("2000-01-01", "TODO")).toBe(true);
    expect(isOverdue("2000-01-01", "DONE")).toBe(false);
    expect(isOverdue(`${today}T00:00:00.000Z`, "TODO")).toBe(false);
    expect(isOverdue(null, "TODO")).toBe(false);
  });

  it("builds task keys and money strings", () => {
    expect(taskKey("FM", 12)).toBe("FM-12");
    expect(taskKey(null, 12)).toBe("");
    expect(fmtMoney(150000, "INR")).toContain("1,50,000");
  });
});

describe("secret storage", () => {
  beforeAll(() => {
    process.env.AUTH_SECRET = "unit-test-secret-that-is-long-enough";
  });

  it("encrypts and decrypts, with a fresh ciphertext each time", async () => {
    const { decrypt, encrypt } = await import("@/lib/crypto");
    const a = encrypt("s3cr3t-value");
    const b = encrypt("s3cr3t-value");
    expect(a).not.toBe(b);
    expect(a).not.toContain("s3cr3t");
    expect(decrypt(a)).toBe("s3cr3t-value");
  });

  it("rejects tampered ciphertext", async () => {
    const { decrypt, encrypt } = await import("@/lib/crypto");
    const buf = Buffer.from(encrypt("hello"), "base64");
    buf[buf.length - 1] ^= 0xff;
    expect(() => decrypt(buf.toString("base64"))).toThrow();
  });

  it("derives a stable job secret that differs from the auth secret", async () => {
    const { jobSecret } = await import("@/lib/crypto");
    expect(jobSecret()).toBe(jobSecret());
    expect(jobSecret()).not.toContain("unit-test-secret");
  });
});
