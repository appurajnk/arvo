import { Sk, SkHeader, SkPage, SkTable, SkTitle } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <SkPage>
      <SkHeader actions={1} titleWidth="w-64" />
      <div className="grid items-start gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
        <div>
          <SkTitle width="w-20" />
          <ul className="space-y-2">
            {[0, 1, 2].map((i) => (
              <li key={i} className="rounded-3xl bg-surface p-4">
                <Sk className="h-[20px] w-32" />
                <Sk className="mt-1.5 h-[16px] w-48" />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <SkTitle width="w-56" />
          <Sk className="mb-3 h-4 w-full max-w-2xl" />
          <SkTable cols={7} rows={10} first={false} />
        </div>
      </div>
    </SkPage>
  );
}
