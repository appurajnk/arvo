import { SkForm, SkHeader, SkPage } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-36" />
      <SkForm fields={0} lines={4} className="max-w-2xl" />
    </SkPage>
  );
}
