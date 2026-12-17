"use server";

import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { hashPairCode, normalizeServerUrl } from "@/lib/push";
import { getSettings } from "@/lib/settings";

/**
 * Wrong guesses are limited per visitor and overall, because a pairing code is only six digits.
 * Kept in memory: the app runs as one container, and a restart only resets the counters.
 */
const WINDOW_MS = 10 * 60_000;
const PER_VISITOR = 8;
const OVERALL = 40;
const fails = new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  const list = (fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  fails.set(key, list);
  return list;
}

export type PairResult = { ok: true; topic: string; server: string; host: string; appName: string } | { ok: false; error: string };

/** Public: a phone that is not signed in exchanges a live pairing code for that person's topic. The code works once. */
export async function redeemPairCode(raw: string): Promise<PairResult> {
  const code = String(raw ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, error: "Enter the 6-digit code shown in Arvo." };

  const h = await headers();
  const visitor = `ip:${(h.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "unknown"}`;
  const now = Date.now();
  if (recent(visitor, now).length >= PER_VISITOR || recent("all", now).length >= OVERALL) {
    return { ok: false, error: "Too many wrong codes. Wait 10 minutes, then get a new code in Arvo." };
  }

  const user = await prisma.user.findUnique({
    where: { pairCodeHash: hashPairCode(code) },
    select: { id: true, active: true, ntfyTopic: true, pairCodeExpiresAt: true, memberships: { select: { organizationId: true }, take: 1 } },
  });
  const live = user && user.active && user.ntfyTopic && user.pairCodeExpiresAt && user.pairCodeExpiresAt.getTime() > now;
  if (!live) {
    recent(visitor, now).push(now);
    recent("all", now).push(now);
    return { ok: false, error: "That code is not valid or has expired. Get a new one in Arvo under Notifications." };
  }

  // Use the code up before handing anything back, so it cannot be used twice.
  const claimed = await prisma.user.updateMany({ where: { id: user.id, pairCodeHash: hashPairCode(code) }, data: { pairCodeHash: null, pairCodeExpiresAt: null } });
  if (claimed.count !== 1) return { ok: false, error: "That code has already been used. Get a new one in Arvo." };

  const orgId = user.memberships[0]?.organizationId;
  const [push, branding] = await Promise.all([getSettings("push", orgId ?? "platform"), getSettings("branding")]);
  const server = normalizeServerUrl(push.serverUrl) ?? "https://ntfy.sh";
  return { ok: true, topic: user.ntfyTopic!, server, host: server.replace(/^https:\/\//, ""), appName: branding.appName || "Arvo" };
}
