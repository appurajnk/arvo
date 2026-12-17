import { PageHeader } from "@/components/ui/core";
import { requirePlatform } from "@/lib/session";
import { getWorkLimits } from "@/lib/work-tracking";
import { WorkLimitsForm } from "../forms";

export const metadata = { title: "Work limits" };

export default async function PlatformWorkPage() {
  await requirePlatform();
  const limits = await getWorkLimits();
  return (
    <>
      <PageHeader title="Work limits" help="workLimits" subtitle="How many tasks each person may have in progress and on pause at the same time. The time each task takes is recorded automatically." />
      <WorkLimitsForm maxInProgress={limits.maxInProgress} maxPaused={limits.maxPaused} />
    </>
  );
}
