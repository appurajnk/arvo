import { SkHeader, SkMetrics, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader />
      <SkMetrics count={4} className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" />
      <SkTable cols={6} />
    </SkPage>
  );
}
