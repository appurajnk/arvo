"use server";

import { redirect } from "next/navigation";
import { audit, getSettings, saveSettings } from "@/lib/settings";

/**
 * First-run only: stores the Google sign-in credentials. Open only until they are saved once.
 * The person must name the platform admin's email, which stays the same across restarts,
 * so a passer-by cannot fill this in first.
 */
export async function completeSetup(_: { error: string } | null, form: FormData): Promise<{ error: string } | null> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const clientId = String(form.get("clientId") ?? "").trim();
  const clientSecret = String(form.get("clientSecret") ?? "").trim();
  if (!email || !clientId || !clientSecret) return { error: "All three fields are required." };

  const existing = await getSettings("google");
  if (existing.clientId && existing.clientSecret) return { error: "Setup has already been completed. Change Google settings in the platform panel." };

  const admin = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  if (!admin) return { error: "PLATFORM_ADMIN_EMAIL is not set on the server, so setup cannot be completed." };
  if (email !== admin) return { error: "That is not the platform admin email this installation was set up with." };
  if (clientId.length > 400 || clientSecret.length > 400) return { error: "Those values are too long." };

  await saveSettings("google", { clientId, clientSecret });
  await audit("setup.completed", "Google sign-in configured during first-run setup", email);
  redirect("/login");
}
