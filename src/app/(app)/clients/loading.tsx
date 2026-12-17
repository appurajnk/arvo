import { SkButton, SkCards, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-48" />
      <div className="mb-4 flex justify-end">
        <SkButton className="w-36" />
      </div>
      <SkCards count={6} stats={3} />
    </SkPage>
  );
}
