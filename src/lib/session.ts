import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./db";
import { toPerms, type Actor, type Perms } from "./permissions";

export const PERSONA_COOKIE = "arvo_persona";

export type PersonaOption = {
  id: string; // "platform" or a membership id
  kind: "platform" | "member";
  label: string;
  sublabel: string;
};

export type SessionUser = { id: string; email: string; name: string; image: string | null; isPlatformAdmin: boolean };

export type MemberContext = {
  user: SessionUser;
  personas: PersonaOption[];
  personaId: string;
  orgId: string;
  orgName: string;
  roleName: string;
  perms: Perms;
  actor: Actor;
};

/** Loads the signed-in user and every persona they may act as. Cached per request. */
export const getSession = cache(async () => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      memberships: {
        include: { organization: true, role: { include: { permissions: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user || !user.active) return null;

  const personas: PersonaOption[] = [];
  if (user.isPlatformAdmin) {
    personas.push({ id: "platform", kind: "platform", label: "Platform Admin", sublabel: "Configure the whole platform" });
  }
  for (const m of user.memberships) {
    personas.push({ id: m.id, kind: "member", label: m.role.name, sublabel: m.organization.name });
  }

  const jar = await cookies();
  const chosen = jar.get(PERSONA_COOKIE)?.value;
  let active = personas.find((p) => p.id === chosen) ?? null;
  if (!active && personas.length === 1) active = personas[0];

  return {
    user: { id: user.id, email: user.email, name: user.name, image: user.image, isPlatformAdmin: user.isPlatformAdmin } as SessionUser,
    personas,
    active,
    memberships: user.memberships,
  };
});

export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** For workspace pages: needs an agency-role persona. */
export const requireMember = cache(async (): Promise<MemberContext> => {
  const s = await requireUser();
  if (!s.active) redirect("/select-persona");
  if (s.active.kind === "platform") redirect("/platform");
  const m = s.memberships.find((x) => x.id === s.active!.id)!;
  const perms = toPerms(m.role.permissions);
  const memberOf = await prisma.projectMember.findMany({
    where: { userId: s.user.id, project: { organizationId: m.organizationId } },
    select: { projectId: true },
  });
  const led = await prisma.project.findMany({ where: { leadId: s.user.id, organizationId: m.organizationId }, select: { id: true } });
  const memberProjectIds = [...new Set([...memberOf.map((x) => x.projectId), ...led.map((x) => x.id)])];
  return {
    user: s.user,
    personas: s.personas,
    personaId: m.id,
    orgId: m.organizationId,
    orgName: m.organization.name,
    roleName: m.role.name,
    perms,
    actor: { userId: s.user.id, perms, memberProjectIds },
  };
});

/** For the platform panel: needs the Platform Admin persona. */
export async function requirePlatform() {
  const s = await requireUser();
  if (!s.user.isPlatformAdmin) redirect("/dashboard");
  if (!s.active) redirect("/select-persona");
  if (s.active.kind !== "platform") redirect("/dashboard");
  return s;
}

export class Forbidden extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
  }
}
