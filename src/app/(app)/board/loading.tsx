import { SkBoard, SkFilters, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-56" lines={2} />
      <SkFilters selects={4} className="mb-4" />
      <SkBoard columns={3} />
    </SkPage>
  );
}
