import { SkBars, SkHeader, SkPage, SkTable, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-36" />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkBars rows={3} />
        <SkBars rows={4} />
        <SkBars rows={5} />
        <SkBars rows={4} />
      </div>
      <section className="mt-6">
        <SkTitle width="w-44" />
        <SkTable cols={7} rows={6} first={false} />
      </section>
    </SkPage>
  );
}
