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

import { fmtDuration, parseDuration } from "@/lib/format";
import { parseDriveUrl, parseOpenGraph } from "@/lib/drive-link";

describe("durations", () => {
  it("reads Jira-style amounts", () => {
    expect(parseDuration("2h 30m")).toBe(150);
    expect(parseDuration("1d")).toBe(480);
    expect(parseDuration("1w 2d")).toBe(2400 + 960);
    expect(parseDuration("1.5")).toBe(90);
    expect(parseDuration("45m")).toBe(45);
    expect(parseDuration("soon")).toBeNull();
    expect(parseDuration("")).toBeNull();
  });
  it("formats minutes back", () => {
    expect(fmtDuration(150)).toBe("2h 30m");
    expect(fmtDuration(3360)).toBe("1w 2d");
    expect(fmtDuration(0)).toBe("0m");
  });
});

describe("Google Drive links", () => {
  it("accepts Drive and Docs addresses and finds the file id", () => {
    expect(parseDriveUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing")).toMatchObject({ kind: "file", fileId: "1AbCdEfGhIjKlMnOp" });
    expect(parseDriveUrl("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit#gid=0")).toMatchObject({ kind: "sheet" });
    expect(parseDriveUrl("https://docs.google.com/document/u/0/d/1AbCdEfGhIjKlMnOp/edit")).toMatchObject({ kind: "doc" });
    expect(parseDriveUrl("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp")).toMatchObject({ kind: "folder" });
    expect(parseDriveUrl("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp")).toMatchObject({ fileId: "1AbCdEfGhIjKlMnOp" });
  });
  it("refuses anything that is not Google Drive", () => {
    for (const bad of [
      "http://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view",
      "https://drive.google.com.evil.example/file/d/1AbCdEfGhIjKlMnOp",
      "https://evil.example/?u=https://drive.google.com/",
      "https://user@drive.google.com/file/d/1AbCdEfGhIjKlMnOp",
      "https://drive.google.com:8443/file/d/1AbCdEfGhIjKlMnOp",
      "http://169.254.169.254/latest/meta-data",
      "javascript:alert(1)",
      "not a link",
    ]) {
      expect(parseDriveUrl(bad)).toBeNull();
    }
  });
  it("reads Open Graph tags in either attribute order", () => {
    const og = parseOpenGraph(
      `<html><head><title>Fallback - Google Drive</title>
       <meta property="og:title" content="Diwali brief &amp; plan.pdf">
       <meta content="https://lh3.googleusercontent.com/abc=w1200" property="og:image">
       <meta name='description' content='A short summary'></head></html>`,
    );
    expect(og).toEqual({ title: "Diwali brief & plan.pdf", description: "A short summary", image: "https://lh3.googleusercontent.com/abc=w1200" });
    expect(parseOpenGraph("<title>Only a title</title>").title).toBe("Only a title");
  });
});

import { fmtClock } from "@/lib/format";
import { average, limitMessage, median, trackedSeconds } from "@/lib/work-math";

describe("work tracking", () => {
  it("explains a refused move to in progress", () => {
    const own = limitMessage("start", { self: true, name: "" }, 1, 1, 'FM-3 "Banner"');
    expect(own).toContain("cannot be moved to in progress");
    expect(own).toContain("You already have 1 task in progress");
    expect(own).toContain("Complete it or pause it");
    expect(limitMessage("start", { self: false, name: "Asha" }, 2, 2, "")).toContain("Asha already has 2 tasks in progress");
  });
  it("explains a refused pause", () => {
    const msg = limitMessage("pause", { self: true, name: "" }, 2, 2, "");
    expect(msg).toContain("You already have 2 tasks on pause");
    expect(msg).toContain("Complete one, or move one back to To do");
  });
  it("adds the running stretch to finished time", () => {
    const start = new Date("2026-01-01T10:00:00Z");
    expect(trackedSeconds({ workSeconds: 600, activeSince: start }, start.getTime() + 90_000)).toBe(690);
    expect(trackedSeconds({ workSeconds: 600, activeSince: null })).toBe(600);
  });
  it("summarises and formats times", () => {
    expect(median([1, 9, 5])).toBe(5);
    expect(median([1, 3])).toBe(2);
    expect(average([])).toBe(0);
    expect(fmtClock(94200)).toBe("26h 10m");
    expect(fmtClock(30)).toBe("<1m");
  });
});

import { hashPairCode, newPairCode, newTopic, normalizeServerUrl } from "@/lib/push";

describe("phone push", () => {
  it("makes long random topics", () => {
    expect(newTopic()).toMatch(/^arvo(-[a-z]{4}){5}$/);
    expect(newPairCode()).toMatch(/^\d{6}$/);
    expect(hashPairCode("123 456")).toBe(hashPairCode("123456"));
    expect(hashPairCode("123456")).not.toBe(hashPairCode("123457"));
    expect(newTopic()).not.toBe(newTopic());
  });
  it("accepts only public https ntfy servers", () => {
    expect(normalizeServerUrl("https://ntfy.sh/")).toBe("https://ntfy.sh");
    expect(normalizeServerUrl(" https://push.agency.example ")).toBe("https://push.agency.example");
    for (const bad of ["http://ntfy.sh", "https://localhost", "https://127.0.0.1", "https://10.0.0.5", "https://[::1]", "https://intranet", "https://ntfy.internal", "https://user:pw@ntfy.sh", "https://ntfy.sh/?x=1", "ntfy.sh", ""]) {
      expect(normalizeServerUrl(bad)).toBeNull();
    }
  });
});
