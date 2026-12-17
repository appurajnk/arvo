import { SkHeader, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-40" />
      <SkTable cols={8} rows={8} first={false} />
    </SkPage>
  );
}
