import { SkFilters, SkHeader, SkMetrics, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-36" />
      <SkMetrics count={4} note={false} className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" />
      <SkFilters search selects={4} />
      <SkTable cols={7} />
    </SkPage>
  );
}
