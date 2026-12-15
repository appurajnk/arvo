import { Bookmark, Bug, CheckSquare, CornerDownRight, Megaphone } from "lucide-react";
import { APPROVAL, CAMPAIGN_STATUS, OVERDUE, PRIORITY, PROMO_TYPE, SPRINT_STATE, STATUS, TASK_TYPE } from "@/lib/help";
import { Badge } from "./core";
import { cn } from "@/lib/cn";

export const StatusBadge = ({ category, name }: { category: string; name?: string | null }) => <Badge tone={STATUS[category]?.tone}>{name || STATUS[category]?.label}</Badge>;
export const PriorityBadge = ({ value }: { value: string }) => <Badge tone={PRIORITY[value]?.tone}>{PRIORITY[value]?.label ?? value}</Badge>;
export const ApprovalBadge = ({ value }: { value: string }) => <Badge tone={APPROVAL[value]?.tone}>{APPROVAL[value]?.label ?? value}</Badge>;
export const SprintBadge = ({ value }: { value: string }) => <Badge tone={SPRINT_STATE[value]?.tone}>{SPRINT_STATE[value]?.label ?? value}</Badge>;
export const CampaignBadge = ({ value }: { value: string }) => <Badge tone={CAMPAIGN_STATUS[value]?.tone}>{CAMPAIGN_STATUS[value]?.label ?? value}</Badge>;
export const PromoBadge = ({ value }: { value: string }) => <Badge tone={PROMO_TYPE[value]?.tone}>{PROMO_TYPE[value]?.label ?? value}</Badge>;
export const OverdueBadge = () => <Badge tone={OVERDUE.tone}>{OVERDUE.label}</Badge>;

const ICONS = { EPIC: Megaphone, STORY: Bookmark, TASK: CheckSquare, BUG: Bug, SUBTASK: CornerDownRight } as const;

/** Small coloured icon for the task type. Its meaning is in the "Task types" legend. */
export function TypeIcon({ type, size = 20 }: { type: string; size?: number }) {
  const Icon = ICONS[type as keyof typeof ICONS] ?? CheckSquare;
  const t = TASK_TYPE[type];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-md", `tone-${t?.tone ?? "sand"}`)} style={{ width: size, height: size }} title={t?.label} aria-label={t?.label}>
      <Icon size={size * 0.6} strokeWidth={2.4} aria-hidden />
    </span>
  );
}
