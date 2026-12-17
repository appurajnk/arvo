import { Sk, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <div className="rounded-3xl bg-surface p-7">
        <Sk className="h-[30px] w-40" />
        <Sk className="mt-2 h-4 w-full" />
        <Sk className="mt-1.5 h-4 w-3/4" />
        <Sk className="mt-6 h-12 w-full !rounded-full" />
      </div>
    </SkPage>
  );
}
