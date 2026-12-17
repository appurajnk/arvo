import { Sk, SkHeader, SkMetrics, SkPage, SkTable, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-60" />
      <SkTitle width="w-32" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-3xl bg-surface p-5">
            <Sk className="h-[20px] w-28" />
            <Sk className="mt-2 h-[21px] w-20 !rounded-full" />
            <Sk className="mt-3 h-4 w-full" />
          </div>
        ))}
      </div>
      <SkTitle className="mt-8" width="w-28" />
      <SkMetrics count={4} className="grid grid-cols-2 gap-3 xl:grid-cols-4" />
      <SkTitle className="mt-8" width="w-36" />
      <SkMetrics count={2} className="grid grid-cols-2 gap-3 xl:grid-cols-4" />
      <SkTitle className="mt-8" width="w-40" />
      <SkTable cols={3} rows={3} first={false} />
    </SkPage>
  );
}
