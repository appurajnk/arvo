"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { Forbidden, requireMember } from "@/lib/session";

const clientSchema = z.object({
  name: z.string().trim().min(1, "A brand name is required.").max(120),
  contactName: z.string().trim().max(120).default(""),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email address.").max(160)]).default(""),
  phone: z.string().trim().max(40).default(""),
  notes: z.string().trim().max(2000).default(""),
});

export type ClientValues = z.input<typeof clientSchema>;

export async function saveClientAction(id: string | null, values: ClientValues) {
  return run(async () => {
    const ctx = await requireMember();
    if (!can(ctx.perms, "clients", id ? "edit" : "create")) throw new Forbidden();
    const data = clientSchema.parse(values);
    if (id) {
      const existing = await prisma.client.findFirst({ where: { id, organizationId: ctx.orgId } });
      if (!existing) throw new Forbidden("That client no longer exists.");
      await prisma.client.update({ where: { id }, data });
    } else {
      await prisma.client.create({ data: { ...data, organizationId: ctx.orgId } });
    }
    return null;
  });
}

export async function deleteClientAction(id: string) {
  return run(async () => {
    const ctx = await requireMember();
    if (!can(ctx.perms, "clients", "delete")) throw new Forbidden();
    const client = await prisma.client.findFirst({ where: { id, organizationId: ctx.orgId }, include: { _count: { select: { projects: true, tasks: true } } } });
    if (!client) return null;
    if (client._count.projects || client._count.tasks) {
      throw new Forbidden(`This brand still has ${client._count.projects} project(s) and ${client._count.tasks} task(s). Move or delete them first.`);
    }
    await prisma.client.delete({ where: { id } });
    return null;
  });
}
