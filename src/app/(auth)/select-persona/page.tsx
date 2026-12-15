import { ArrowRight, Building2, ShieldCheck } from "lucide-react";
import { choosePersona, signOutAction } from "@/app/actions/session";
import { Card, buttonClass } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Choose a persona" };

export default async function SelectPersonaPage() {
  const s = await requireUser();

  return (
    <Card tone="surface" className="!p-7">
      <h1 className="flex items-center gap-2 text-[22px] font-semibold">
        How are you working today?
        <InfoTip help="persona" />
      </h1>
      <p className="mt-1 text-muted">
        Signed in as {s.user.email}. Pick the role to act as - you can switch later from the top bar.
      </p>

      {s.personas.length === 0 ? (
        <p className="tone-butter mt-5 rounded-2xl px-4 py-3 text-[13px]">
          Your account has no role yet. Ask your agency admin to give you one under Employees.
        </p>
      ) : (
        <ul className="mt-5 space-y-2">
          {s.personas.map((p) => (
            <li key={p.id}>
              <form action={choosePersona.bind(null, p.id)}>
                <button type="submit" className={`lift press flex w-full items-center gap-3 rounded-2xl p-4 text-left ${p.kind === "platform" ? "tone-lilac" : "tone-sky"}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/10">
                    {p.kind === "platform" ? <ShieldCheck size={19} aria-hidden /> : <Building2 size={19} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{p.label}</span>
                    <span className="block truncate text-[12.5px] opacity-80">{p.sublabel}</span>
                  </span>
                  <ArrowRight size={17} aria-hidden />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={signOutAction} className="mt-5">
        <button type="submit" className={buttonClass("ghost", "sm")}>
          Sign out
        </button>
      </form>
    </Card>
  );
}
