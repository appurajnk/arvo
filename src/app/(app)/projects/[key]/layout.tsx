import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { ProjectTabs } from "@/components/project/tabs";
import { Badge, EmptyState, buttonClass } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { Sk } from "@/components/ui/skeleton";
import { loadProject } from "@/lib/project-service";

/** Project name, key and client. Loads on its own so the tabs and the page skeleton appear at once. */
async function ProjectHeading({ projectKey }: { projectKey: string }) {
  const { project, canView } = await loadProject(projectKey);
  if (!canView) {
    return (
      <EmptyState
        title="You do not have access to this project"
        action={
          <Link href="/projects" className={buttonClass("soft")}>
            Back to projects
          </Link>
        }
      >
        Your current role only shows projects you lead or are a member of. Ask the project lead or an agency admin to add you as a member.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <p className="font-display min-w-0 break-words text-[17px] font-semibold">{project.name}</p>
        <Badge tone="lilac">{project.key}</Badge>
        <InfoTip help="projectKey" label="About the project key" />
        <Badge tone={project.client ? "sky" : "sand"}>{project.client?.name ?? "Internal"}</Badge>
        {project.archived && <Badge tone="butter">Archived</Badge>}
      </div>
      <div className="mt-3">
        <ProjectTabs projectKey={project.key} />
      </div>
    </>
  );
}

function HeadingSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading project…</span>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <Sk className="h-[26px] w-48" />
        <Sk className="h-[21px] w-12 !rounded-full" />
        <Sk className="h-[21px] w-24 !rounded-full" />
      </div>
      <div className="mt-3 flex gap-1 px-1 pb-1">
        {["w-[88px]", "w-[74px]", "w-[72px]", "w-[86px]", "w-[90px]"].map((w, i) => (
          <Sk key={i} className={`h-9 ${w} !rounded-full`} />
        ))}
      </div>
    </div>
  );
}

export default async function ProjectLayout({ children, params }: { children: ReactNode; params: Promise<{ key: string }> }) {
  const { key } = await params;
  return (
    <div>
      <div className="mb-5">
        <Link href="/projects" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-muted hover:text-ink">
          <ChevronLeft size={14} aria-hidden /> All projects
        </Link>
        <Suspense fallback={<HeadingSkeleton />}>
          <ProjectHeading projectKey={key} />
        </Suspense>
      </div>
      {children}
    </div>
  );
}
