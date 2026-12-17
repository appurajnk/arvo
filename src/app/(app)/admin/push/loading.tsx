import { SkButton, SkForm, SkHeader, SkPage, SkTable, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader titleWidth="w-60" />
      <div className="max-w-3xl space-y-5">
        <SkForm fields={2} lines={2} />
        <SkForm fields={0} lines={7} />
        <SkButton />
        <section>
          <SkTitle width="w-56" />
          <SkTable cols={3} rows={5} first={false} />
        </section>
      </div>
    </SkPage>
  );
}
