"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar, Bar } from "@/components/ui/core";
import { CampaignBadge, PromoBadge } from "@/components/ui/badges";
import { InfoTip } from "@/components/ui/info-tip";
import { NewWorkButton } from "@/components/shell/client";
import { useApp } from "@/components/task/provider";
import { fmtDate, fmtMoney } from "@/lib/format";
import { CAMPAIGN_STATUS, PROMO_TYPE } from "@/lib/help";
import { cn } from "@/lib/cn";

export type CampaignCard = {
  id: string;
  title: string;
  client: string | null;
  projectKey: string;
  projectName: string;
  owner: string | null;
  promoType: string;
  status: string;
  budget: number;
  startDate: string | null;
  endDate: string | null;
  total: number;
  done: number;
};

export function CampaignGrid({ campaigns, currency }: { campaigns: CampaignCard[]; currency: string }) {
  const { openTask } = useApp();
  const [status, setStatus] = useState("");
  const [promo, setPromo] = useState("");
  const shown = campaigns.filter((c) => (!status || c.status === status) && (!promo || c.promoType === promo));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label>
          <span className="sr-only">Filter by status</span>
          <select className="field !w-auto !py-2 text-[13px]" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Status: all</option>
            {Object.entries(CAMPAIGN_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by promotion type</span>
          <select className="field !w-auto !py-2 text-[13px]" value={promo} onChange={(e) => setPromo(e.target.value)}>
            <option value="">Type: all</option>
            {Object.entries(PROMO_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <span className="ml-auto text-[12px] tabular-nums text-faint">
          {shown.length} of {campaigns.length}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((c) => (
          <article key={c.id} className={cn("lift flex flex-col rounded-3xl p-5", `tone-${PROMO_TYPE[c.promoType]?.tone ?? "sky"}`)}>
            <div className="flex items-start gap-2">
              <button type="button" onClick={() => openTask(c.id)} className="min-w-0 flex-1 text-left">
                <h2 className="text-balance text-[17px] font-semibold leading-snug text-ink hover:underline">{c.title}</h2>
              </button>
              <CampaignBadge value={c.status} />
            </div>
            <p className="mt-1 text-[12.5px] opacity-85">
              {c.client ?? "Internal"} ·{" "}
              <Link href={`/projects/${c.projectKey}/backlog`} className="underline-offset-2 hover:underline">
                {c.projectName}
              </Link>
            </p>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[12.5px]">
              <div>
                <dt className="flex items-center gap-1 opacity-70">
                  Type <InfoTip help="promoType" className="!text-current opacity-70" />
                </dt>
                <dd className="mt-0.5">
                  <PromoBadge value={c.promoType} />
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 opacity-70">
                  Budget <InfoTip help="budget" className="!text-current opacity-70" />
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink">{fmtMoney(c.budget, currency)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="flex items-center gap-1 opacity-70">
                  Dates <InfoTip help="campaignDates" className="!text-current opacity-70" />
                </dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {c.startDate || c.endDate ? `${c.startDate ? fmtDate(c.startDate, "UTC") : "…"} → ${c.endDate ? fmtDate(c.endDate, "UTC") : "…"}` : "Not set"}
                </dd>
              </div>
            </dl>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1 text-[12px] opacity-80">
                Progress <InfoTip help="campaignProgress" className="!text-current opacity-70" />
                <span className="ml-auto tabular-nums">
                  {c.done} of {c.total} tasks done
                </span>
              </div>
              <Bar value={c.done} max={c.total} tone="mint" />
            </div>

            <div className="mt-4 flex items-center gap-2">
              <Avatar name={c.owner} />
              <span className="min-w-0 flex-1 truncate text-[12.5px]">{c.owner ?? "No owner"}</span>
              <NewWorkButton label="Add task" size="sm" variant="soft" epicId={c.id} />
            </div>
          </article>
        ))}
      </div>
      {!shown.length && <p className="rounded-3xl bg-surface py-8 text-center text-faint">No campaigns match these filters.</p>}
    </div>
  );
}
