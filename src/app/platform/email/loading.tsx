import { SkButton, SkForm, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-28" />
      <div className="max-w-2xl space-y-5">
        <SkForm fields={3} />
        <SkForm fields={6} />
        <SkButton />
      </div>
    </SkPage>
  );
}
