import { SkForm, SkHeader, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-36" />
      <SkForm fields={0} lines={2} title={false} className="mb-5 max-w-3xl" />
      <SkTable cols={5} rows={3} first={false} />
    </SkPage>
  );
}
