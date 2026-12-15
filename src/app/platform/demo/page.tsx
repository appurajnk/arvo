import { Card, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import type { Legend } from "@/lib/help";
import { demoDataPresent } from "@/lib/seed";
import { requirePlatform } from "@/lib/session";
import { DemoPanel } from "../forms";

export const metadata = { title: "Demo data" };

const DEMO_STATE: Legend = {
  present: { label: "Demo data present", tone: "butter", help: "Sample records are mixed in with real ones. Remove them before real use." },
  removed: { label: "No demo data", tone: "mint", help: "Only records created by your team remain." },
};

export default async function PlatformDemoPage() {
  await requirePlatform();
  const present = await demoDataPresent();
  const [people, clients, projects, tasks] = present
    ? await Promise.all([
        prisma.user.count({ where: { isDemo: true } }),
        prisma.client.count({ where: { isDemo: true } }),
        prisma.project.count({ where: { isDemo: true } }),
        prisma.task.count({ where: { isDemo: true } }),
      ])
    : [0, 0, 0, 0];

  return (
    <>
      <PageHeader title="Demo data" help="demoData" legends={[{ title: "Status", items: DEMO_STATE }]} subtitle="Sample content loaded on first start so you can explore the app before adding real work." />
      <Card tone={present ? "butter" : "mint"} className="max-w-2xl">
        <span className="rounded-full bg-field px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap text-ink">{present ? "Demo data present" : "No demo data"}</span>
        {present ? (
          <>
            <p className="mt-3 text-[13.5px]">
              This installation still contains sample records: <b>{people}</b> sample {people === 1 ? "person" : "people"}, <b>{clients}</b> client {clients === 1 ? "brand" : "brands"}, <b>{projects}</b> {projects === 1 ? "project" : "projects"} and <b>{tasks}</b> {tasks === 1 ? "task" : "tasks"}.
            </p>
            <p className="mt-2 text-[13px] opacity-85">
              The sample people use made-up addresses ending in @agency.example, so they can never sign in. Remove the demo data once you are ready to use Arvo for real work. It is not loaded again afterwards.
            </p>
          </>
        ) : (
          <p className="mt-3 text-[13.5px]">There is no demo data in this installation. Everything you see was created by your team. Demo data cannot be loaded again from here.</p>
        )}
        <div className="mt-4">
          <DemoPanel present={present} />
        </div>
      </Card>
    </>
  );
}
