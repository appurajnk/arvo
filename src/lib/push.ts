import { createHash, randomInt } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { getSettings } from "./settings";

/**
 * Phone push through ntfy (https://ntfy.sh or a self-hosted ntfy server).
 *
 * Each person has a private, random topic. Their phone's ntfy app subscribes to it and
 * Arvo publishes to it. Anyone who knows a topic name can read its messages, so topics are
 * long random strings and are shown only to their owner.
 */

export type PushKind = "assigned" | "comment" | "mention" | "approval" | "reminder" | "completed" | "other";

export const PUSH_KINDS: { key: PushKind; label: string; help: string }[] = [
  { key: "assigned", label: "Task assigned", help: "A task is assigned to the person." },
  { key: "mention", label: "Mentions", help: "Someone writes @Name in a comment." },
  { key: "comment", label: "Comments", help: "A new comment on a task the person is assigned to, reported or watches." },
  { key: "approval", label: "Approvals", help: "Work is submitted for review, approved or sent back for changes." },
  { key: "reminder", label: "Deadline reminders", help: "A deadline is near or has passed." },
  { key: "completed", label: "Task completed", help: "A task the person reported or watches is done." },
  { key: "other", label: "Everything else", help: "Invitations and being added as a watcher." },
];

const TAGS: Record<PushKind, string> = {
  assigned: "clipboard",
  comment: "speech_balloon",
  mention: "wave",
  approval: "white_check_mark",
  reminder: "alarm_clock",
  completed: "tada",
  other: "bell",
};

const CONSONANTS = "bdfghjklmnprstvz";
const VOWELS = "aeiou";

/**
 * A private topic that is easy to read out and type: five made-up four-letter words,
 * for example "arvo-kobi-tame-ruso-fila-nedo". About 63 bits of randomness.
 */
export function newTopic(): string {
  const word = () => Array.from({ length: 2 }, () => CONSONANTS[randomInt(CONSONANTS.length)]! + VOWELS[randomInt(VOWELS.length)]!).join("");
  return `arvo-${Array.from({ length: 5 }, word).join("-")}`;
}

export const PAIR_CODE_MINUTES = 10;

/** A six-digit pairing code. Short on purpose: it is typed on a phone, works once and expires quickly. */
export function newPairCode(): string {
  return String(randomInt(1_000_000)).padStart(6, "0");
}

export function hashPairCode(code: string): string {
  return createHash("sha256").update(`arvo-pair:${code.replace(/\D/g, "")}`).digest("hex");
}

/** Tidies a server address typed by an admin. Returns null when it is not a usable https address. */
export function normalizeServerUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) return null;
    const host = u.hostname.toLowerCase();
    if (isIP(host.replace(/^\[|\]$/g, "")) || host === "localhost" || !host.includes(".") || /\.(local|internal|lan|home|localhost)$/.test(host)) return null;
    return `https://${u.host}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

function isPrivateAddress(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

/** The server must be a public internet host, so an agency setting cannot point Arvo at internal services. */
async function assertPublicHost(server: string) {
  const host = new URL(server).hostname;
  const addresses = await lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("The ntfy server address does not point to a public internet host.");
}

type Message = { kind: PushKind; title: string; body: string; click: string };

async function publish(server: string, token: string, topic: string, m: Message): Promise<void> {
  const res = await fetch(`${server}/`, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ topic, title: m.title.slice(0, 200), message: (m.body || m.title).slice(0, 1500), tags: [TAGS[m.kind]], priority: m.kind === "reminder" || m.kind === "mention" ? 4 : 3, ...(m.click ? { click: m.click } : {}) }),
  });
  if (!res.ok) throw new Error(`The ntfy server answered ${res.status}${res.status === 401 || res.status === 403 ? " (check the access token)" : res.status === 429 ? " (too many messages - try later)" : ""}.`);
}

/** Sends one notification to several phones, if the agency has push switched on for this kind of event. Never throws. */
export async function pushToPhones(orgId: string, topics: string[], m: Message): Promise<void> {
  if (!topics.length) return;
  try {
    const s = await getSettings("push", orgId);
    if (!s.enabled || s[m.kind] === false) return;
    const server = normalizeServerUrl(s.serverUrl);
    if (!server) return;
    await assertPublicHost(server);
    const results = await Promise.allSettled(topics.map((t) => publish(server, s.accessToken, t, m)));
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (failed) console.warn("[arvo] push failed:", failed.reason instanceof Error ? failed.reason.message : failed.reason);
  } catch (e) {
    console.warn("[arvo] push skipped:", e instanceof Error ? e.message : e);
  }
}

/** Sends a test message and reports what happened, for the "Send test" buttons. */
export async function testPush(orgId: string, topic: string, appName: string): Promise<{ ok: boolean; message: string }> {
  const s = await getSettings("push", orgId);
  if (!s.enabled) return { ok: false, message: "Phone notifications are switched off for this agency." };
  const server = normalizeServerUrl(s.serverUrl);
  if (!server) return { ok: false, message: "The ntfy server address saved by the agency admin is not valid." };
  try {
    await assertPublicHost(server);
    await publish(server, s.accessToken, topic, { kind: "other", title: `${appName} test`, body: "Phone notifications are working.", click: (process.env.APP_URL ?? "").replace(/\/$/, "") });
    return { ok: true, message: "Test sent. It should arrive on the phone within a few seconds." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The test could not be sent." };
  }
}
