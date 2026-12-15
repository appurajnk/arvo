import { prisma } from "./db";
import { queueEmail } from "./mailer";

type Note = { title: string; body?: string; link?: string; orgId?: string | null; dedupeKey?: string };

/** Creates an in-app notification for each user and queues an email when email is configured. */
export async function notify(userIds: (string | null | undefined)[], note: Note, exceptUserId?: string) {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x) && x !== exceptUserId))];
  if (!ids.length) return;
  const users = await prisma.user.findMany({ where: { id: { in: ids }, active: true }, select: { id: true, email: true, isDemo: true } });
  if (!users.length) return;
  await prisma.notification.createMany({
    data: users.map((u) => ({ userId: u.id, organizationId: note.orgId ?? null, title: note.title, body: note.body ?? "", link: note.link ?? "" })),
  });
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  for (const u of users) {
    if (u.isDemo) continue;
    const text = [note.title, note.body, note.link ? `${base}${note.link}` : ""].filter(Boolean).join("\n\n");
    await queueEmail(u.email, note.title, text, note.dedupeKey ? `${note.dedupeKey}:${u.id}` : undefined);
  }
}

/** Users in the agency whose role (any of them) holds the given permission. */
export async function usersWithPermission(orgId: string, module: string, action: string): Promise<string[]> {
  const rows = await prisma.membership.findMany({
    where: { organizationId: orgId, role: { permissions: { some: { module, action } } }, user: { active: true } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}
