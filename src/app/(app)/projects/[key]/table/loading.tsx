import { SkFilters, SkHeader, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={2} titleWidth="w-28" />
      <SkFilters search selects={4} />
      <SkTable cols={8} rows={10} />
    </SkPage>
  );
}
