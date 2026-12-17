import { SkButton, SkForm, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-60" />
      <div className="max-w-2xl space-y-5">
        <SkForm fields={4} />
        <SkForm fields={2} />
        <SkForm fields={2} />
        <SkButton />
      </div>
    </SkPage>
  );
}
