"use server";

import { redirect } from "next/navigation";
import { sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { audit, getSettings, saveSettings } from "@/lib/settings";

/** First-run only: exchanges the one-time token for the right to store Google sign-in credentials. */
export async function completeSetup(_: { error: string } | null, form: FormData): Promise<{ error: string } | null> {
  const token = String(form.get("token") ?? "").trim();
  const clientId = String(form.get("clientId") ?? "").trim();
  const clientSecret = String(form.get("clientSecret") ?? "").trim();
  if (!token || !clientId || !clientSecret) return { error: "All three fields are required." };

  const existing = await getSettings("google");
  if (existing.clientId && existing.clientSecret) return { error: "Setup has already been completed. Change Google settings in the platform panel." };

  const row = await prisma.setupToken.findFirst({ where: { tokenHash: sha256(token), usedAt: null } });
  if (!row) return { error: "That setup token is not valid. Copy the latest one from the server logs - it changes on every restart." };

  // Claim the token first so it cannot be used twice.
  const claimed = await prisma.setupToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return { error: "That setup token has already been used." };

  await saveSettings("google", { clientId, clientSecret });
  await audit("setup.completed", "Google sign-in configured during first-run setup");
  redirect("/login");
}
