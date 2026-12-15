import type { Priority, StatusCategory, TaskType } from "@prisma/client";
import { prisma } from "./db";
import { randomToken, sha256 } from "./crypto";
import { DEFAULT_ROLES } from "./permissions";
import { getSettings } from "./settings";

export const DEFAULT_CHANNELS: [string, "DIGITAL" | "OFFLINE"][] = [
  ["Social Media", "DIGITAL"],
  ["Paid Ads", "DIGITAL"],
  ["Website / SEO", "DIGITAL"],
  ["Email / WhatsApp", "DIGITAL"],
  ["Outdoor / Print", "OFFLINE"],
  ["Events / BTL", "OFFLINE"],
  ["Radio / TV", "OFFLINE"],
];

export const DEFAULT_WORKFLOW: [string, StatusCategory][] = [
  ["To do", "TODO"],
  ["In progress", "IN_PROGRESS"],
  ["In review", "IN_PROGRESS"],
  ["Done", "DONE"],
];

export async function createDefaultRoles(organizationId: string) {
  for (const r of DEFAULT_ROLES) {
    const exists = await prisma.role.findUnique({ where: { organizationId_name: { organizationId, name: r.name } } });
    if (exists) continue;
    await prisma.role.create({
      data: {
        organizationId,
        name: r.name,
        description: r.description,
        isSystem: r.name === "Admin",
        permissions: { create: r.grants.map(([module, action, scope]) => ({ module, action, scope })) },
      },
    });
  }
}

export async function createDefaultChannels(organizationId: string) {
  const count = await prisma.channel.count({ where: { organizationId } });
  if (count) return;
  await prisma.channel.createMany({ data: DEFAULT_CHANNELS.map(([name, kind], order) => ({ organizationId, name, kind, order })) });
}

/**
 * Runs on every server start. Idempotent: creates the default agency, roles and platform admin,
 * issues a setup token while Google sign-in is not configured, and loads demo data once.
 */
export async function ensureBootstrap() {
  let org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" } });
  if (!org) org = await prisma.organization.create({ data: { name: "My Agency", slug: "default" } });
  await createDefaultRoles(org.id);
  await createDefaultChannels(org.id);

  const adminEmail = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail) {
    const admin = await prisma.user.upsert({
      where: { email: adminEmail },
      create: { email: adminEmail, name: adminEmail.split("@")[0]!, isPlatformAdmin: true, department: "Management" },
      update: { isPlatformAdmin: true, active: true },
    });
    const adminRole = await prisma.role.findUnique({ where: { organizationId_name: { organizationId: org.id, name: "Admin" } } });
    const hasAny = await prisma.membership.count({ where: { userId: admin.id, organizationId: org.id } });
    if (adminRole && !hasAny) await prisma.membership.create({ data: { userId: admin.id, organizationId: org.id, roleId: adminRole.id } });
  } else {
    console.warn("[arvo] PLATFORM_ADMIN_EMAIL is not set - nobody will be able to sign in.");
  }

  const google = await getSettings("google");
  if (!google.clientId || !google.clientSecret) {
    const token = randomToken(18);
    await prisma.setupToken.deleteMany({ where: { usedAt: null } });
    await prisma.setupToken.create({ data: { tokenHash: sha256(token) } });
    const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
    console.log("\n==================== ARVO FIRST-RUN SETUP ====================");
    console.log(" Google sign-in is not configured yet.");
    console.log(` Open:        ${base}/setup`);
    console.log(` Setup token: ${token}`);
    console.log(" The token works once and is replaced on every restart.");
    console.log("==============================================================\n");
  }

  const demo = await prisma.setting.findUnique({ where: { scope_key: { scope: "platform", key: "demoState" } } });
  if (!demo) {
    await seedDemo(org.id);
    await prisma.setting.create({ data: { scope: "platform", key: "demoState", value: JSON.stringify({ state: "loaded" }) } });
    console.log("[arvo] Demo data loaded. Remove it from Platform > Demo data.");
  }
}

const day = (offset: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};

type DemoTask = {
  title: string;
  description?: string;
  type?: TaskType;
  assignee?: string;
  channel?: string;
  due?: number;
  priority?: Priority;
  status?: number; // index into DEFAULT_WORKFLOW
  approval?: "NOT_SUBMITTED" | "PENDING_REVIEW" | "CHANGES_REQUESTED" | "APPROVED";
  points?: number;
  sprint?: boolean;
  subtasks?: string[];
};

async function seedDemo(organizationId: string) {
  const employeeRole = await prisma.role.findUnique({ where: { organizationId_name: { organizationId, name: "Employee" } } });
  const managerRole = await prisma.role.findUnique({ where: { organizationId_name: { organizationId, name: "Account Manager" } } });
  if (!employeeRole || !managerRole) return;

  const people: Record<string, string> = {};
  for (const [name, department, role] of [
    ["Anjali", "Design", employeeRole.id],
    ["Rahul", "Production", employeeRole.id],
    ["Arjun", "Performance Marketing", employeeRole.id],
    ["Meera", "Account Management", managerRole.id],
  ] as const) {
    const u = await prisma.user.upsert({
      where: { email: `${name.toLowerCase()}@agency.example` },
      create: { email: `${name.toLowerCase()}@agency.example`, name, department, isDemo: true },
      update: {},
    });
    people[name] = u.id;
    await prisma.membership.upsert({
      where: { userId_organizationId_roleId: { userId: u.id, organizationId, roleId: role } },
      create: { userId: u.id, organizationId, roleId: role },
      update: {},
    });
  }

  const channels = Object.fromEntries((await prisma.channel.findMany({ where: { organizationId } })).map((c) => [c.name, c.id]));

  const projects: {
    key: string;
    name: string;
    client: [string, string, string, string];
    lead: string;
    campaign: { title: string; promo: "DIGITAL" | "OFFLINE" | "BOTH"; budget: number; start: number; end: number };
    sprint?: { name: string; goal: string; start: number; end: number };
    tasks: DemoTask[];
    backlog: DemoTask[];
  }[] = [
    {
      key: "UN",
      name: "Urban Nest",
      client: ["Urban Nest", "Priya Nair", "priya@urbannest.example", "+91 98765 00001"],
      lead: "Meera",
      campaign: { title: "Winter Home Refresh", promo: "BOTH", budget: 150000, start: -10, end: 20 },
      sprint: { name: "UN Sprint 1", goal: "Ship launch creatives and event branding", start: -4, end: 10 },
      tasks: [
        { title: "Instagram campaign creatives", description: "Create 5 feed creatives and 3 story adaptations.", assignee: "Anjali", channel: "Social Media", due: 2, priority: "HIGH", status: 1, approval: "PENDING_REVIEW", points: 5, sprint: true, subtasks: ["Feed creatives x5", "Story adaptations x3"] },
        { title: "Product launch event branding", description: "Stage backdrop, standees and invite artwork.", assignee: "Meera", channel: "Events / BTL", due: 5, priority: "MEDIUM", status: 1, points: 8, sprint: true },
        { title: "Launch teaser reel", description: "15 second teaser for Instagram and YouTube Shorts.", assignee: "Anjali", channel: "Social Media", due: 7, priority: "MEDIUM", status: 0, points: 3, sprint: true },
        { title: "Landing page copy", assignee: "Arjun", channel: "Website / SEO", due: -1, priority: "HIGH", status: 2, approval: "CHANGES_REQUESTED", points: 3, sprint: true },
        { title: "Brand tone guide", assignee: "Meera", due: -6, priority: "LOW", status: 3, approval: "APPROVED", points: 2, sprint: true },
      ],
      backlog: [
        { title: "Influencer shortlist", assignee: "Arjun", channel: "Social Media", due: 14, priority: "LOW", points: 3 },
        { title: "Fix wrong logo on standee artwork", type: "BUG", assignee: "Rahul", channel: "Outdoor / Print", due: 3, priority: "URGENT", points: 1 },
      ],
    },
    {
      key: "FM",
      name: "FreshMart",
      client: ["FreshMart", "Vikram Das", "vikram@freshmart.example", "+91 98765 00002"],
      lead: "Meera",
      campaign: { title: "FreshMart Store Launch", promo: "OFFLINE", budget: 220000, start: -6, end: 30 },
      tasks: [],
      backlog: [
        { title: "Outdoor hoarding design", description: "Prepare artwork for two roadside hoardings.", assignee: "Rahul", channel: "Outdoor / Print", due: 3, priority: "HIGH", approval: "PENDING_REVIEW", points: 5 },
        { title: "Monthly social media calendar", description: "Draft next month's content calendar.", assignee: "Anjali", channel: "Social Media", due: 6, priority: "LOW", points: 3 },
        { title: "Newspaper insert layout", assignee: "Rahul", channel: "Outdoor / Print", due: 9, priority: "MEDIUM", points: 3 },
        { title: "Radio spot script", type: "STORY", assignee: "Meera", channel: "Radio / TV", due: 11, priority: "MEDIUM", points: 2 },
      ],
    },
    {
      key: "TN",
      name: "TechNova",
      client: ["TechNova", "Nisha Menon", "nisha@technova.example", "+91 98765 00003"],
      lead: "Arjun",
      campaign: { title: "Year-end Lead Generation", promo: "DIGITAL", budget: 90000, start: -12, end: 8 },
      tasks: [],
      backlog: [
        { title: "Google Ads campaign setup", description: "Build search campaign and conversion tracking.", assignee: "Arjun", channel: "Paid Ads", due: -2, priority: "MEDIUM", status: 3, approval: "APPROVED", points: 5 },
        { title: "LinkedIn lead form ads", assignee: "Arjun", channel: "Paid Ads", due: 4, priority: "HIGH", status: 1, points: 5 },
        { title: "Weekly performance report", assignee: "Arjun", channel: "Paid Ads", due: 1, priority: "MEDIUM", points: 2 },
      ],
    },
  ];

  let rank = Date.now() - 100000;
  for (const p of projects) {
    const client = await prisma.client.create({
      data: { organizationId, name: p.client[0], contactName: p.client[1], email: p.client[2], phone: p.client[3], isDemo: true },
    });
    const project = await prisma.project.create({
      data: {
        organizationId,
        key: p.key,
        name: p.name,
        description: `All work for ${p.name}.`,
        clientId: client.id,
        leadId: people[p.lead],
        isDemo: true,
        members: { create: Object.values(people).map((userId) => ({ userId })) },
        statuses: { create: DEFAULT_WORKFLOW.map(([name, category], order) => ({ name, category, order })) },
      },
      include: { statuses: { orderBy: { order: "asc" } } },
    });
    let number = 1;
    const epic = await prisma.task.create({
      data: {
        organizationId,
        projectId: project.id,
        number: number++,
        type: "EPIC",
        title: p.campaign.title,
        description: `Campaign for ${p.name}.`,
        clientId: client.id,
        assigneeId: people[p.lead],
        reporterId: people[p.lead],
        dueDate: day(p.campaign.end),
        statusCategory: "IN_PROGRESS",
        workflowStatusId: project.statuses[1]!.id,
        rank: rank++,
        isDemo: true,
        campaign: { create: { promoType: p.campaign.promo, budget: p.campaign.budget, startDate: day(p.campaign.start), endDate: day(p.campaign.end), status: "ACTIVE" } },
      },
    });
    const sprint = p.sprint
      ? await prisma.sprint.create({
          data: { projectId: project.id, name: p.sprint.name, goal: p.sprint.goal, state: "ACTIVE", startDate: day(p.sprint.start), endDate: day(p.sprint.end) },
        })
      : null;
    if (!sprint) await prisma.sprint.create({ data: { projectId: project.id, name: `${p.key} Sprint 1`, goal: "", state: "PLANNED" } });

    for (const t of [...p.tasks, ...p.backlog]) {
      const status = project.statuses[t.status ?? 0]!;
      const created = await prisma.task.create({
        data: {
          organizationId,
          projectId: project.id,
          number: number++,
          type: t.type ?? "TASK",
          title: t.title,
          description: t.description ?? "",
          clientId: client.id,
          assigneeId: t.assignee ? people[t.assignee] : null,
          reporterId: people[p.lead],
          channelId: t.channel ? channels[t.channel] : null,
          dueDate: t.due !== undefined ? day(t.due) : null,
          priority: t.priority ?? "MEDIUM",
          statusCategory: status.category,
          workflowStatusId: status.id,
          approvalStatus: t.approval ?? "NOT_SUBMITTED",
          epicId: epic.id,
          sprintId: t.sprint && sprint ? sprint.id : null,
          storyPoints: t.points ?? null,
          completedAt: status.category === "DONE" ? day(-1) : null,
          rank: rank++,
          isDemo: true,
        },
      });
      for (const s of t.subtasks ?? []) {
        await prisma.task.create({
          data: {
            organizationId,
            projectId: project.id,
            number: number++,
            type: "SUBTASK",
            title: s,
            clientId: client.id,
            assigneeId: created.assigneeId,
            reporterId: people[p.lead],
            parentId: created.id,
            epicId: epic.id,
            statusCategory: "TODO",
            workflowStatusId: project.statuses[0]!.id,
            rank: rank++,
            isDemo: true,
          },
        });
      }
    }
    await prisma.project.update({ where: { id: project.id }, data: { nextNumber: number } });

    if (sprint && p.sprint) {
      const total = p.tasks.filter((t) => t.sprint).reduce((n, t) => n + (t.points ?? 0), 0);
      const done = p.tasks.filter((t) => t.sprint && t.status === 3).reduce((n, t) => n + (t.points ?? 0), 0);
      const days = -p.sprint.start;
      for (let i = 0; i <= days; i++) {
        const remaining = i === days ? total - done : total - Math.round((done * i) / Math.max(1, days));
        await prisma.sprintSnapshot.create({
          data: { sprintId: sprint.id, day: day(p.sprint.start + i).toISOString().slice(0, 10), totalPoints: total, remainingPoints: remaining },
        });
      }
    }
  }

  // Two quick standalone assignments, to show that a task does not need a project.
  for (const [title, who, due] of [
    ["Send revised rate card to FreshMart", "Meera", 1],
    ["Renew stock photo subscription", "Anjali", 4],
  ] as const) {
    await prisma.task.create({
      data: { organizationId, title, assigneeId: people[who], reporterId: people["Meera"], dueDate: day(due), rank: rank++, isDemo: true },
    });
  }
}

/** Deletes everything flagged as demo data. */
export async function removeDemoData() {
  await prisma.task.deleteMany({ where: { isDemo: true } });
  await prisma.project.deleteMany({ where: { isDemo: true } });
  await prisma.client.deleteMany({ where: { isDemo: true } });
  await prisma.user.deleteMany({ where: { isDemo: true } });
  await prisma.setting.upsert({
    where: { scope_key: { scope: "platform", key: "demoState" } },
    create: { scope: "platform", key: "demoState", value: JSON.stringify({ state: "removed" }) },
    update: { value: JSON.stringify({ state: "removed" }) },
  });
}

export async function demoDataPresent(): Promise<boolean> {
  return (await prisma.user.count({ where: { isDemo: true } })) + (await prisma.project.count({ where: { isDemo: true } })) > 0;
}
