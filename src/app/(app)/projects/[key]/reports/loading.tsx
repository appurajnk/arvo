import { Sk, SkHeader, SkMetrics, SkPage, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-32" />
      <SkMetrics count={4} className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" />
      <div className="grid gap-4 xl:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-3xl bg-surface p-5">
            <SkTitle width="w-28" />
            <Sk className="h-[280px] w-full !rounded-2xl" />
          </div>
        ))}
      </div>
    </SkPage>
  );
}
