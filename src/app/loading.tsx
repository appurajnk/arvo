"use client";

import { usePathname } from "next/navigation";
import { Sk, SkHeader, SkMetrics, SkPage, SkTable } from "@/components/ui/skeleton";

const AUTH_PATHS = ["/login", "/setup", "/select-persona", "/pair"];

/**
 * Shown on a full page load while the frame around a page (sidebar and top bar) is still
 * being prepared. Mirrors the frame of whichever area is being opened.
 */
export default function RootLoading() {
  const pathname = usePathname();

  if (AUTH_PATHS.some((p) => pathname.startsWith(p))) {
    return (
      <SkPage>
        <div className="flex min-h-dvh items-center justify-center px-4 py-10">
          <div className="w-full max-w-[460px]">
            <div className="mb-6 flex items-center gap-3">
              <Sk className="h-11 w-11 !rounded-2xl" />
              <div>
                <Sk className="h-[27px] w-24" />
                <Sk className="mt-1 h-4 w-56" />
              </div>
            </div>
            <div className="rounded-3xl bg-surface p-7">
              <Sk className="h-[30px] w-40" />
              <Sk className="mt-2 h-4 w-full" />
              <Sk className="mt-6 h-12 w-full !rounded-full" />
            </div>
          </div>
        </div>
      </SkPage>
    );
  }

  const groups = pathname.startsWith("/platform") ? [1, 6, 3] : [5, 3, 3, 4];
  return (
    <SkPage>
      <div className="mx-auto flex min-h-dvh w-full max-w-[1600px] flex-col lg:flex-row">
        <div className="shrink-0 px-4 pt-4 lg:h-dvh lg:w-[232px] lg:pb-6 lg:pl-5 lg:pr-2 lg:pt-6">
          <div className="mb-1 flex items-center gap-2.5 px-2">
            <Sk className="h-8 w-8 !rounded-xl" />
            <div>
              <Sk className="h-[22px] w-16" />
              <Sk className="mt-1 h-[13px] w-24" />
            </div>
          </div>
          <div className="mt-4 flex gap-1 overflow-hidden pb-2 lg:mt-6 lg:flex-col lg:gap-5 lg:pb-0">
            {groups.map((items, g) => (
              <div key={g} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
                <Sk className="mb-1 ml-3 hidden h-[13px] w-16 lg:block" />
                {Array.from({ length: items }, (_, i) => (
                  <div key={i} className="flex h-9 items-center gap-2.5 px-3">
                    <Sk className="h-[17px] w-[17px] !rounded-md" />
                    <Sk className={i % 2 ? "h-[16px] w-20" : "h-[16px] w-28"} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1 px-4 pb-16 lg:px-8">
          <div className="flex items-center justify-end gap-2 py-4 lg:py-6">
            <Sk className="h-10 w-10 !rounded-full" />
            <Sk className="h-10 w-44 !rounded-full" />
          </div>
          <SkHeader />
          <SkMetrics count={4} className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" />
          <SkTable cols={6} />
        </div>
      </div>
    </SkPage>
  );
}
