import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "./db";
import { can, canOnProject } from "./permissions";
import { requireMember } from "./session";

/** Loads a project by its key for the signed-in member, with what they may do in it. Cached per request. */
export const loadProject = cache(async (rawKey: string) => {
  const ctx = await requireMember();
  const key = decodeURIComponent(rawKey).toUpperCase();
  const project = await prisma.project.findUnique({
    where: { organizationId_key: { organizationId: ctx.orgId, key } },
    include: { client: { select: { id: true, name: true } }, lead: { select: { id: true, name: true } } },
  });
  if (!project) notFound();
  return {
    ctx,
    project,
    canView: canOnProject(ctx.actor, "view", project),
    canEdit: canOnProject(ctx.actor, "edit", project),
    canDelete: canOnProject(ctx.actor, "delete", project),
    canManageSprints: can(ctx.perms, "sprints", "manage"),
  };
});

/** Active people in the agency, for lead and member pickers. */
export function listOrgUsers(orgId: string) {
  return prisma.user.findMany({
    where: { active: true, memberships: { some: { organizationId: orgId } } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
