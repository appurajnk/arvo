"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { getSession, PERSONA_COOKIE, requireUser } from "@/lib/session";

export async function signInWithGoogle() {
  await signIn("google", { redirectTo: "/select-persona" });
}

export async function signOutAction() {
  (await cookies()).delete(PERSONA_COOKIE);
  await signOut({ redirectTo: "/login" });
}

/** Sets the persona the user acts as. Only personas that belong to them are accepted. */
export async function choosePersona(personaId: string) {
  const s = await getSession();
  if (!s) redirect("/login");
  const persona = s.personas.find((p) => p.id === personaId);
  if (!persona) redirect("/select-persona");
  (await cookies()).set(PERSONA_COOKIE, persona.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  redirect(persona.kind === "platform" ? "/platform" : "/dashboard");
}

export async function markNotificationsRead(ids?: string[]) {
  return run(async () => {
    const s = await requireUser();
    await prisma.notification.updateMany({ where: { userId: s.user.id, readAt: null, ...(ids?.length ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
    return null;
  });
}
