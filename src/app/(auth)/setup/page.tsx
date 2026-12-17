import Link from "next/link";
import { Card } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { getSettings } from "@/lib/settings";
import { SetupForm } from "./form";

export const metadata = { title: "First-run setup" };

export default async function SetupPage() {
  const google = await getSettings("google");
  const done = Boolean(google.clientId && google.clientSecret);
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const redirectUri = `${base}/api/auth/callback/google`;

  return (
    <Card tone="surface" className="!p-7">
      <h1 className="flex items-center gap-2 text-[22px] font-semibold">
        First-run setup
        <InfoTip help="google" />
      </h1>
      {done ? (
        <>
          <p className="mt-2 text-muted">Setup is complete. Google sign-in details can be changed later in the platform panel.</p>
          <Link href="/login" className="mt-5 inline-block font-semibold underline">
            Go to sign in
          </Link>
        </>
      ) : (
        <>
          <p className="mt-1 text-muted">Connect Google sign-in so people can log in. This page closes once the details are saved.</p>
          <ol className="mt-5 list-decimal space-y-2 pl-5 text-[13px] text-muted">
            <li>
              In Google Cloud Console, open <b className="text-ink">APIs &amp; Services → Credentials</b> and create an <b className="text-ink">OAuth client ID</b> of type <b className="text-ink">Web application</b>.
            </li>
            <li>
              Under <b className="text-ink">Authorised redirect URIs</b> add exactly:
              <code className="mt-1.5 block select-all break-all rounded-xl bg-field px-3 py-2 text-[12.5px] text-ink">{redirectUri}</code>
            </li>
            <li>Enter the platform admin email, then paste the client ID and secret below.</li>
          </ol>
          <SetupForm />
        </>
      )}
    </Card>
  );
}
