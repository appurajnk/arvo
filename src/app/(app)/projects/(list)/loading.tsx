import { SkCards, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-36" />
      <SkCards count={6} stats={4} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" />
    </SkPage>
  );
}
