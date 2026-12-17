import { Sk, SkHeader, SkPage, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-32" />
      <section className="mb-6">
        <SkTitle width="w-48" />
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2].map((i) => (
            <Sk key={i} className="h-[38px] w-44 !rounded-2xl" />
          ))}
        </div>
      </section>
      {[4, 6].map((rows, s) => (
        <section key={s} className="mb-6">
          <div className="mb-2.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-1">
            <div className="flex items-center gap-2.5">
              <Sk className="h-[22px] w-36" />
              <Sk className="h-[21px] w-16 !rounded-full" />
              <Sk className="h-4 w-24" />
            </div>
            <Sk className="h-8 w-28 !rounded-full" />
          </div>
          <div className="space-y-1.5 rounded-3xl bg-surface p-2">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex items-center gap-2.5 rounded-2xl px-3 py-2">
                <Sk className="h-[18px] w-3" />
                <Sk className="h-[18px] w-[18px] !rounded-md" />
                <Sk className="h-[14px] w-12" />
                <Sk className={i % 2 ? "h-[18px] w-2/5" : "h-[18px] w-3/5"} />
                <Sk className="ml-auto h-[21px] w-16 !rounded-full" />
                <Sk className="h-[20px] w-7 !rounded-full" />
                <Sk className="h-[22px] w-[22px] !rounded-full" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </SkPage>
  );
}
