"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { newTopic, normalizeServerUrl, testPush } from "@/lib/push";
import { Forbidden, requireMember } from "@/lib/session";
import { audit, getSettings, saveSettings } from "@/lib/settings";

/* ---------- each person's own phone ---------- */

/** Creates the person's private topic the first time, and switches their push on. */
export async function connectPhoneAction() {
  return run(async () => {
    const ctx = await requireMember();
    const me = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { ntfyTopic: true } });
    await prisma.user.update({ where: { id: ctx.user.id }, data: { ntfyTopic: me?.ntfyTopic ?? newTopic(), pushEnabled: true } });
    return null;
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
    await prisma.user.update({ where: { id: ctx.user.id }, data: { ntfyTopic: newTopic() } });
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
