import { Sk, SkHeader, SkPage, SkRows } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-48" />
      <div className="mb-5 flex items-center gap-2.5 rounded-3xl bg-surface p-5">
        <Sk className="h-[18px] w-[18px] !rounded-md" />
        <Sk className="h-[22px] w-56" />
        <Sk className="h-[21px] w-16 !rounded-full" />
      </div>
      <SkRows count={8} />
    </SkPage>
  );
}
