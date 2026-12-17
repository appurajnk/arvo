import { Card } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { PairForm } from "./form";

export const metadata = { title: "Connect your phone" };

export default async function PairPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = ((await searchParams).code ?? "").replace(/\D/g, "").slice(0, 6);
  return (
    <Card tone="surface" className="!p-7">
      <h1 className="flex items-center gap-2 text-[22px] font-semibold">
        Connect your phone
        <InfoTip help="pushMine" />
      </h1>
      <PairForm initialCode={code} />
    </Card>
  );
}
