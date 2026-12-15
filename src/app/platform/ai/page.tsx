import { Card, PageHeader, SectionTitle } from "@/components/ui/core";
import { AI_MODELS } from "@/lib/ai";
import { requirePlatform } from "@/lib/session";
import { getMaskedSettings } from "@/lib/settings";
import { AiForm } from "../forms";

export const metadata = { title: "AI" };

export default async function PlatformAiPage() {
  await requirePlatform();
  const { values, has } = await getMaskedSettings("ai");
  return (
    <>
      <PageHeader title="AI" help="ai" subtitle="Connection details for Anthropic's Claude models." />
      <div className="max-w-2xl space-y-5">
        <Card tone="lilac">
          <p className="font-display text-[15px] font-semibold">No AI features use this yet</p>
          <p className="mt-1 text-[13px]">
            Nothing in Arvo calls an AI model today. This page only stores the key and model so they are ready when AI features are added. Leaving it empty changes nothing. The only request ever made is the one you trigger with Test connection.
          </p>
        </Card>
        <Card>
          <SectionTitle help="The key is stored encrypted and is never shown again after saving.">Anthropic connection</SectionTitle>
          <AiForm model={values.model} hasKey={Boolean(has.apiKey)} models={AI_MODELS} />
        </Card>
      </div>
    </>
  );
}
