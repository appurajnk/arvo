import { PageHeader } from "@/components/ui/core";
import { requirePlatform } from "@/lib/session";
import { getMaskedSettings } from "@/lib/settings";
import { EmailForm } from "../forms";

export const metadata = { title: "Email" };

export default async function PlatformEmailPage() {
  const s = await requirePlatform();
  const { values, has } = await getMaskedSettings("email");
  return (
    <>
      <PageHeader title="Email" help="email" subtitle="Notification emails (assignments, reminders, approvals, mentions) are sent through the provider chosen here." />
      <EmailForm
        values={{
          provider: values.provider,
          fromName: values.fromName,
          fromEmail: values.fromEmail,
          smtpHost: values.smtpHost,
          smtpPort: Number(values.smtpPort) || 587,
          smtpSecure: Boolean(values.smtpSecure),
          smtpUser: values.smtpUser,
        }}
        has={{ smtpPass: Boolean(has.smtpPass), sendgridKey: Boolean(has.sendgridKey) }}
        adminEmail={s.user.email}
      />
    </>
  );
}
