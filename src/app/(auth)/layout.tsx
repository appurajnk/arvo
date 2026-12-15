import { getSettings } from "@/lib/settings";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const b = await getSettings("branding");
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex items-center gap-3">
          <span className="font-display flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-[22px] font-bold text-accent-ink" aria-hidden>
            {(b.appName || "Arvo").slice(0, 1).toUpperCase()}
          </span>
          <div>
            <p className="font-display text-[22px] font-semibold leading-tight">{b.appName || "Arvo"}</p>
            <p className="text-[12.5px] text-faint">{b.agencyName || "Clients, campaigns and projects in one place"}</p>
          </div>
        </div>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
