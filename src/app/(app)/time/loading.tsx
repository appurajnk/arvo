import { Sk, SkBars, SkHeader, SkMetrics, SkPage, SkTable, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={4} titleWidth="w-52" />
      <SkMetrics count={5} className="grid grid-cols-2 gap-3 lg:grid-cols-5" />
      <section className="mt-6">
        <SkTitle width="w-28" />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-3xl bg-surface p-5">
              <div className="flex items-center gap-2">
                <Sk className="h-6 w-6 !rounded-full" />
                <Sk className="h-[20px] w-32" />
              </div>
              <Sk className="mt-2.5 h-[18px] w-full" />
            </div>
          ))}
        </div>
      </section>
      <section className="mt-6">
        <SkTitle width="w-36" />
        <SkTable cols={10} rows={5} first={false} />
      </section>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <SkBars rows={4} />
        <SkBars rows={4} />
        <SkBars rows={4} />
        <SkBars rows={4} />
      </div>
      <section className="mt-6">
        <SkTitle width="w-24" />
        <SkTable cols={9} rows={8} />
      </section>
    </SkPage>
  );
}
