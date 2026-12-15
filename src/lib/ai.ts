import Anthropic from "@anthropic-ai/sdk";
import { getSettings } from "./settings";

export const AI_MODELS = [
  { id: "claude-fable-5-2", label: "Claude Fable 5.2 (most capable)" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (balanced)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (fastest)" },
];

/** Verifies the stored key and model with a one-token request. No AI features use this yet. */
export async function testAi(): Promise<{ ok: boolean; message: string }> {
  const s = await getSettings("ai");
  if (!s.apiKey) return { ok: false, message: "An API key is required." };
  try {
    const client = new Anthropic({ apiKey: s.apiKey });
    const res = await client.messages.create({ model: s.model, max_tokens: 8, messages: [{ role: "user", content: "Reply with OK" }] });
    return { ok: true, message: `Connected. Model ${res.model} responded.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message.slice(0, 300) : "Request failed." };
  }
}
