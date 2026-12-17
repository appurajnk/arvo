import { SkHeader, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-36" />
      <SkTable cols={4} rows={12} first={false} />
    </SkPage>
  );
}
