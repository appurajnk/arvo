import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { can, canOnTask } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { presignDownload } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMember();
  const { id } = await params;
  const a = await prisma.attachment.findFirst({ where: { id, task: { organizationId: ctx.orgId } }, include: { task: true } });
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const visible = canOnTask(ctx.actor, "view", a.task) || (a.task.type === "EPIC" && can(ctx.perms, "campaigns", "view"));
  if (!visible) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = await presignDownload(a.storageKey, a.name);
  if (!url) return NextResponse.json({ error: "File storage is not configured." }, { status: 503 });
  return NextResponse.redirect(url);
}
