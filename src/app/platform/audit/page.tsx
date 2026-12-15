import { EmptyState, PageHeader, TableWrap, Th } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { requirePlatform } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Audit log" };

export default async function PlatformAuditPage() {
  await requirePlatform();
  const [rows, locale] = await Promise.all([prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200 }), getSettings("locale")]);
  const year = new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: locale.timezone });

  return (
    <>
      <PageHeader title="Audit log" help="audit" subtitle={`The latest 200 configuration and administration changes, newest first. Times are in ${locale.timezone.replace(/_/g, " ")}.`} />
      {rows.length === 0 ? (
        <EmptyState title="Nothing recorded yet">
          The audit log lists who changed which setting and when. An entry is added automatically each time someone saves or tests something in the platform panel, or changes people, roles or channels in an agency.
        </EmptyState>
      ) : (
        <TableWrap>
          <table className="w-full min-w-[720px] text-[13.5px]">
            <thead>
              <tr>
                <Th help={`When it happened, in the ${locale.timezone.replace(/_/g, " ")} time zone (set under Branding & locale).`}>Time</Th>
                <Th help="The email of the person who made the change. 'System' means it happened without a signed-in person, for example during first-run setup.">Who</Th>
                <Th help="A short code for what was done: area, item, then what happened. For example platform.email.saved.">Action</Th>
                <Th help="Specifics of the change. Secrets such as passwords and API keys are never written here.">Detail</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-bg [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl [&>td]:px-3 [&>td]:py-2.5 [&>td]:align-top">
                  <td className="whitespace-nowrap tabular-nums text-muted">
                    {fmtDateTime(r.createdAt, locale.timezone)} {year.format(r.createdAt)}
                  </td>
                  <td className="break-all">{r.userEmail ?? <span className="text-faint">System</span>}</td>
                  <td>
                    <code className="whitespace-nowrap rounded-lg bg-field px-2 py-0.5 text-[12.5px]">{r.action}</code>
                  </td>
                  <td className="min-w-[220px] break-words text-muted">{r.detail || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
