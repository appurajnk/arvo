import { PageHeader } from "@/components/ui/core";
import { requirePlatform } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { BrandingForm } from "../forms";

export const metadata = { title: "Branding & locale" };

const FALLBACK_TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "UTC",
];

function timeZones(current: string): string[] {
  let list = FALLBACK_TIMEZONES;
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone");
    if (supported?.length) list = supported;
  } catch {
    /* older runtime - use the short list */
  }
  return [...new Set(["Asia/Kolkata", "UTC", ...(current ? [current] : []), ...list])].sort((a, b) => a.localeCompare(b));
}

export default async function PlatformBrandingPage() {
  await requirePlatform();
  const [branding, locale, reminders] = await Promise.all([getSettings("branding"), getSettings("locale"), getSettings("reminders")]);
  return (
    <>
      <PageHeader
        title="Branding & locale"
        help="How the app looks and which currency, time zone and reminder timing it uses. These apply to everyone on this installation."
        subtitle="Name, logo and accent colour; currency and time zone; deadline reminder timing."
      />
      <BrandingForm
        values={{
          appName: branding.appName,
          agencyName: branding.agencyName,
          logoUrl: branding.logoUrl,
          accent: branding.accent,
          currency: locale.currency,
          timezone: locale.timezone,
          daysBefore: Number(reminders.daysBefore) || 0,
          notifyOverdue: Boolean(reminders.notifyOverdue),
        }}
        timezones={timeZones(locale.timezone)}
      />
    </>
  );
}
