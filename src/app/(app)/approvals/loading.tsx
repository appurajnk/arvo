import { SkHeader, SkMetrics, SkPage, SkRows, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-40" />
      <SkMetrics count={2} note={false} className="mb-6 grid grid-cols-2 gap-3 md:max-w-xl" />
      <section className="mb-8">
        <SkTitle width="w-44" />
        <SkRows count={4} buttons={3} />
      </section>
      <section>
        <SkTitle width="w-44" />
        <SkRows count={2} buttons={1} />
      </section>
    </SkPage>
  );
}
