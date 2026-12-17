import { SkBoard, SkFilters, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={2} titleWidth="w-28" />
      <SkFilters selects={2} className="mb-4" />
      <SkBoard columns={4} />
    </SkPage>
  );
}
