import { Sk, SkForm, SkHeader, SkPage, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-36" />
      <div className="space-y-5">
        <SkForm fields={4} />
        <div className="rounded-3xl bg-surface p-5">
          <SkTitle width="w-36" />
          <div className="grid gap-1.5 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Sk key={i} className="h-[40px] w-full !rounded-2xl" />
            ))}
          </div>
        </div>
        <div className="rounded-3xl bg-surface p-5">
          <SkTitle width="w-44" />
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Sk key={i} className="h-[46px] w-full !rounded-2xl" />
            ))}
          </div>
        </div>
        <SkForm fields={0} lines={3} />
      </div>
    </SkPage>
  );
}
