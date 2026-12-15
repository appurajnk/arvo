import { NextResponse } from "next/server";
import { APPROVAL, PRIORITY, STATUS, TASK_TYPE } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { listTasks } from "@/lib/task-service";

export const dynamic = "force-dynamic";

/** Neutralises spreadsheet formulas and escapes quotes. */
function cell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** CSV of the tasks the member may see. Optional ?project=KEY limits it to one project. */
export async function GET(req: Request) {
  const ctx = await requireMember();
  if (!can(ctx.perms, "reports", "view") && !can(ctx.perms, "tasks", "view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const project = new URL(req.url).searchParams.get("project");
  const tasks = await listTasks(ctx, project ? { project: { key: project } } : {}, [{ createdAt: "asc" }]);

  const header = ["Key", "Type", "Title", "Client brand", "Campaign", "Project", "Sprint", "Assignee", "Channel", "Due date", "Priority", "Status", "Status group", "Approval", "Story points"];
  const rows = tasks.map((t) => [
    t.key,
    t.isCampaign ? "Campaign" : TASK_TYPE[t.type]?.label,
    t.title,
    t.clientName,
    t.epicTitle,
    t.projectName,
    t.sprintName,
    t.assigneeName,
    t.channelName,
    t.dueDate?.slice(0, 10),
    PRIORITY[t.priority]?.label,
    t.statusName,
    STATUS[t.statusCategory]?.label,
    APPROVAL[t.approvalStatus]?.label,
    t.storyPoints,
  ]);
  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const name = `arvo-tasks${project ? `-${project.replace(/[^\w-]/g, "")}` : ""}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
}
