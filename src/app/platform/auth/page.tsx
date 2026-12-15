import { CopyBlock } from "@/components/admin/kit";
import { Card, PageHeader, SectionTitle } from "@/components/ui/core";
import { requirePlatform } from "@/lib/session";
import { getMaskedSettings } from "@/lib/settings";
import { GoogleForm } from "../forms";

export const metadata = { title: "Google sign-in" };

export default async function PlatformAuthPage() {
  await requirePlatform();
  const { values, has } = await getMaskedSettings("google");
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const redirectUri = `${base}/api/auth/callback/google`;

  return (
    <>
      <PageHeader title="Google sign-in" help="google" subtitle="People sign in with their Google account. Only invited email addresses are let in." />
      <div className="max-w-2xl space-y-5">
        <Card tone="rose">
          <p className="font-display text-[15px] font-semibold">Wrong values lock everyone out</p>
          <p className="mt-1 text-[13px]">
            If the client ID or secret is wrong, nobody - including you - can sign in again. Stay signed in here after saving and try signing in from a private browser window first. If sign-in fails, correct the values in this window before closing it.
          </p>
        </Card>

        <Card>
          <SectionTitle help="googleRedirect">Redirect URI</SectionTitle>
          <p className="mb-2 text-[13px] text-muted">
            In Google Cloud Console, open <b className="text-ink">APIs &amp; Services → Credentials</b>, open your OAuth client and add this exact address under <b className="text-ink">Authorised redirect URIs</b>.
          </p>
          <CopyBlock value={redirectUri} />
          {!base && <p className="mt-2 text-[12px] text-[var(--rose-ink)]">The APP_URL environment variable is not set, so this address is incomplete. Set APP_URL to the public address of this app and restart.</p>}
        </Card>

        <Card>
          <SectionTitle help="Copy both values from the same OAuth client (type: Web application) in Google Cloud Console.">OAuth client</SectionTitle>
          <GoogleForm clientId={values.clientId} hasSecret={Boolean(has.clientSecret)} />
        </Card>
      </div>
    </>
  );
}
