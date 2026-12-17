import { SkForm, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-44" />
      <div className="max-w-2xl space-y-5">
        <SkForm fields={6} />
        <SkForm fields={0} lines={6} />
      </div>
    </SkPage>
  );
}
