import { SkButton, SkForm, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-48" />
      <div className="max-w-2xl space-y-5">
        <SkForm fields={0} lines={3} />
        <SkForm fields={0} lines={2} />
        <SkForm fields={2} cols={1} />
      </div>
    </SkPage>
  );
}
