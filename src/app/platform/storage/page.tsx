import { CopyBlock } from "@/components/admin/kit";
import { Card, PageHeader, SectionTitle } from "@/components/ui/core";
import { requirePlatform } from "@/lib/session";
import { getMaskedSettings } from "@/lib/settings";
import { StorageForm } from "../forms";

export const metadata = { title: "File storage" };

export default async function PlatformStoragePage() {
  await requirePlatform();
  const { values, has } = await getMaskedSettings("storage");
  let origin = "https://your-app-address";
  try {
    if (process.env.APP_URL) origin = new URL(process.env.APP_URL).origin;
  } catch {
    /* keep the placeholder */
  }
  const cors = JSON.stringify([{ AllowedOrigins: [origin], AllowedMethods: ["PUT", "GET"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }], null, 2);

  return (
    <>
      <PageHeader title="File storage" help="storage" subtitle="Task attachments are uploaded straight from the browser to this bucket. Until it is set up, attachments are unavailable." />
      <div className="max-w-2xl space-y-5">
        <Card>
          <SectionTitle help="The bucket and the access key Arvo uses to create upload and download links.">Bucket</SectionTitle>
          <StorageForm
            values={{ endpoint: values.endpoint, region: values.region, bucket: values.bucket, accessKeyId: values.accessKeyId, forcePathStyle: Boolean(values.forcePathStyle) }}
            hasSecret={Boolean(has.secretAccessKey)}
          />
        </Card>

        <Card tone="butter">
          <SectionTitle help="CORS is a browser safety rule. Without this rule the bucket refuses uploads coming from the app's web address, even when Test connection succeeds.">
            The bucket needs a CORS rule
          </SectionTitle>
          <p className="mb-2 text-[13px]">
            Files go from the person's browser directly to the bucket, so the bucket must allow <b>PUT</b> requests from this app&apos;s address ({origin}). Add this rule in the bucket&apos;s CORS settings (Amazon S3: Permissions → CORS; Cloudflare R2: Settings → CORS policy).
          </p>
          <CopyBlock value={cors} label="Copy rule" />
        </Card>
      </div>
    </>
  );
}
