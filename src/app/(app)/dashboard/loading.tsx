import { SkBars, SkHeader, SkMetrics, SkPage, SkTable, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-44" />
      <SkMetrics count={5} className="grid grid-cols-2 gap-3 lg:grid-cols-5" />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section>
          <SkTitle width="w-36" />
          <SkTable cols={5} rows={6} />
        </section>
        <div className="space-y-6">
          <SkBars rows={5} />
          <SkBars rows={3} />
        </div>
      </div>
    </SkPage>
  );
}
