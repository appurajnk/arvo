import { SkCards, SkFilters, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-44" />
      <SkFilters selects={2} className="mb-4" />
      <SkCards count={6} stats={4} />
    </SkPage>
  );
}
