import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { emailEnabled } from "@/lib/mailer";
import QRCode from "qrcode";
import { normalizeServerUrl } from "@/lib/push";
import { MarkAllRead } from "./mark-read";
import { PhoneCard } from "./phone";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const ctx = await requireMember();
  const [{ timezone }, items, emailOn, push, me] = await Promise.all([
    getSettings("locale"),
    prisma.notification.findMany({ where: { userId: ctx.user.id }, orderBy: { createdAt: "desc" }, take: 150 }),
    emailEnabled(),
    getSettings("push", ctx.orgId),
    prisma.user.findUnique({ where: { id: ctx.user.id }, select: { ntfyTopic: true, pushEnabled: true } }),
  ]);
  const server = normalizeServerUrl(push.serverUrl);
  const topicUrl = server && me?.ntfyTopic ? `${server}/${me.ntfyTopic}` : null;
  const qr = topicUrl ? await QRCode.toString(topicUrl, { type: "svg", margin: 1, width: 168, color: { dark: "#1c1b1a", light: "#ffffff" } }) : null;
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        help="notifications"
        legends={[
          {
            title: "Markers",
            items: {
              new: { label: "New", tone: "sky", help: "You have not opened or marked this as read yet." },
              read: { label: "Read", tone: "sand", help: "Already seen." },
            },
          },
        ]}
        subtitle={emailOn ? `These are also sent to ${ctx.user.email}.` : "Email delivery is off, so alerts appear only here."}
      >
        {unread > 0 && <MarkAllRead />}
      </PageHeader>

      <PhoneCard
        available={Boolean(push.enabled && server)}
        canManage={can(ctx.perms, "settings", "manage")}
        server={server ?? ""}
        topic={me?.ntfyTopic ?? null}
        enabled={me?.pushEnabled ?? true}
        qr={qr}
      />

      {items.length ? (
        <ul className="space-y-2">
          {items.map((n) => {
            const inner = (
              <>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-line" : "dot-sky"}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {!n.readAt && <span className="sr-only">New: </span>}
                    {n.title}
                  </span>
                  {n.body && <span className="mt-0.5 block text-[13px] text-muted">{n.body}</span>}
                </span>
                <time className="shrink-0 text-[12px] tabular-nums text-faint" dateTime={n.createdAt.toISOString()}>
                  {fmtDateTime(n.createdAt, timezone)}
                </time>
              </>
            );
            const cls = `flex items-start gap-3 rounded-3xl px-4 py-3.5 ${n.readAt ? "bg-surface" : "tone-sky"}`;
            return (
              <li key={n.id}>
                {n.link ? (
                  <Link href={n.link} className={`${cls} hover:opacity-90`}>
                    {inner}
                  </Link>
                ) : (
                  <div className={cls}>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="No notifications yet">You are notified when a task is assigned to you, a deadline is near, your work is reviewed, or someone mentions you in a comment.</EmptyState>
      )}
    </>
  );
}
