import Link from "next/link";
import { redirect } from "next/navigation";
import { signInWithGoogle } from "@/app/actions/session";
import { Card, buttonClass } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { getSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  AccessDenied: "That Google account has not been invited. Ask your agency admin to add your email under Employees, then try again.",
  Configuration: "Google sign-in is not set up correctly. The platform admin should check the Google client ID, secret and redirect address.",
  Verification: "The sign-in link is no longer valid. Please try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await getSession();
  if (s) redirect("/");
  const { error } = await searchParams;
  const google = await getSettings("google");
  const ready = Boolean(google.clientId && google.clientSecret);

  return (
    <Card tone="surface" className="!p-7">
      <h1 className="flex items-center gap-2 text-[22px] font-semibold">
        Sign in
        <InfoTip help="Arvo uses your Google account - there is no separate password. Only people who have been invited by an admin can sign in." />
      </h1>
      <p className="mt-1 text-muted">Use the Google account your agency invited.</p>

      {error && (
        <p role="alert" className="tone-rose mt-4 rounded-2xl px-4 py-3 text-[13px] font-medium">
          {ERRORS[error] ?? "Sign-in failed. Please try again."}
        </p>
      )}

      {ready ? (
        <form action={signInWithGoogle} className="mt-6">
          <button type="submit" className={buttonClass("primary", "md", "h-12 w-full text-[14.5px]")}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.200 0-9.600-3.300-11.300-7.900l-6.500 5C9.500 39.600 16.200 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.200-2.200 4.200-4.100 5.600l6.200 5.200C37 39.200 44 34 44 24c0-1.300-.100-2.400-.400-3.500z" />
            </svg>
            Continue with Google
          </button>
        </form>
      ) : (
        <div className="tone-butter mt-6 rounded-2xl px-4 py-3 text-[13px]">
          <p className="font-semibold">Google sign-in is not set up yet.</p>
          <p className="mt-1">
            The person installing Arvo needs to finish first-run setup with the one-time token printed in the server logs.{" "}
            <Link href="/setup" className="font-semibold underline">
              Open setup
            </Link>
          </p>
        </div>
      )}
    </Card>
  );
}
