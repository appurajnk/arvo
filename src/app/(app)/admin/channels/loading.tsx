import { SkHeader, SkPage, SkTable } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-36" />
      <SkTable cols={5} rows={7} first={false} />
    </SkPage>
  );
}
