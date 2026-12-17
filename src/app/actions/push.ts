"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import QRCode from "qrcode";
import { PAIR_CODE_MINUTES, hashPairCode, newPairCode, newTopic, normalizeServerUrl, testPush } from "@/lib/push";
import { Forbidden, requireMember } from "@/lib/session";
import { audit, getSettings, saveSettings } from "@/lib/settings";

/* ---------- each person's own phone ---------- */

/**
 * Makes a short code the person types on their phone at /pair. The phone exchanges it for
 * the private topic, so nobody has to copy the long topic by hand.
 */
export async function startPairingAction() {
  return run(async () => {
    const ctx = await requireMember();
    const me = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { ntfyTopic: true } });
    let code = newPairCode();
    // Codes are unique while they are live; draw again on the rare clash.
    for (let i = 0; i < 5 && (await prisma.user.findUnique({ where: { pairCodeHash: hashPairCode(code) }, select: { id: true } })); i++) code = newPairCode();
    await prisma.user.update({
      where: { id: ctx.user.id },
      data: { ntfyTopic: me?.ntfyTopic ?? newTopic(), pushEnabled: true, pairCodeHash: hashPairCode(code), pairCodeExpiresAt: new Date(Date.now() + PAIR_CODE_MINUTES * 60_000) },
    });
    const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
    const url = `${base}/pair?code=${code}`;
    const qr = await QRCode.toString(url, { type: "svg", margin: 1, width: 168, color: { dark: "#1c1b1a", light: "#ffffff" } });
    return { code, qr, pairUrl: `${base.replace(/^https?:\/\//, "")}/pair`, minutes: PAIR_CODE_MINUTES };
  });
}

export async function setMyPushAction(enabled: boolean) {
  return run(async () => {
    const ctx = await requireMember();
    await prisma.user.update({ where: { id: ctx.user.id }, data: { pushEnabled: z.boolean().parse(enabled) } });
    return null;
  });
}

/** Replaces the topic. The phone must subscribe again; the old topic stops receiving. */
export async function resetMyTopicAction() {
  return run(async () => {
    const ctx = await requireMember();
    await prisma.user.update({ where: { id: ctx.user.id }, data: { ntfyTopic: newTopic(), pairCodeHash: null, pairCodeExpiresAt: null } });
    return null;
  });
}

export async function testMyPushAction() {
  return run(async () => {
    const ctx = await requireMember();
    const me = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { ntfyTopic: true } });
    if (!me?.ntfyTopic) throw new Forbidden("Connect your phone first.");
    const branding = await getSettings("branding");
    const res = await testPush(ctx.orgId, me.ntfyTopic, branding.appName || "Arvo");
    if (!res.ok) throw new Forbidden(res.message);
    return res.message;
  });
}

/* ---------- agency admin ---------- */

const flag = z.boolean();
const PushInput = z.object({
  enabled: flag,
  serverUrl: z.string().trim().max(300),
  accessToken: z.string().trim().max(400),
  assigned: flag,
  comment: flag,
  mention: flag,
  approval: flag,
  reminder: flag,
  completed: flag,
  other: flag,
});

export async function savePushSettingsAction(input: z.input<typeof PushInput>) {
  return run(async () => {
    const ctx = await requireMember();
    if (!can(ctx.perms, "settings", "manage")) throw new Forbidden();
    const v = PushInput.parse(input);
    const serverUrl = normalizeServerUrl(v.serverUrl || "https://ntfy.sh");
    if (!serverUrl) throw new Forbidden("The server address must be a public https address, for example https://ntfy.sh.");
    await saveSettings("push", { ...v, serverUrl }, ctx.orgId);
    await audit("agency.push.saved", `Phone notifications ${v.enabled ? "on" : "off"}; server ${serverUrl}`, ctx.user.email, ctx.orgId);
    return null;
  });
}

/** Clears the saved access token (an empty field on the form keeps it). */
export async function clearPushTokenAction() {
  return run(async () => {
    const ctx = await requireMember();
    if (!can(ctx.perms, "settings", "manage")) throw new Forbidden();
    await saveSettings("push", { accessToken: "" }, ctx.orgId, ["accessToken"]);
    return null;
  });
}
