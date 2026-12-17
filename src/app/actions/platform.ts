"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { AI_MODELS, testAi } from "@/lib/ai";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/mailer";
import { createDefaultChannels, createDefaultRoles, removeDemoData } from "@/lib/seed";
import { requirePlatform } from "@/lib/session";
import { audit, saveSettings } from "@/lib/settings";
import { testStorage } from "@/lib/storage";

type TestResult = { ok: boolean; message: string };

/** Every platform action starts here: only the Platform Admin persona gets past. Returns their email for the audit log. */
async function admin(): Promise<string> {
  const s = await requirePlatform();
  return s.user.email;
}

const text = (max = 300) => z.string().trim().max(max, "That value is too long.");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Google sign-in ----------

const GoogleInput = z.object({
  clientId: text(400).min(1, "The Google client ID is required."),
  clientSecret: text(400),
});

export async function saveGoogle(input: z.input<typeof GoogleInput>) {
  return run(async () => {
    const email = await admin();
    const v = GoogleInput.parse(input);
    await saveSettings("google", v);
    await audit("platform.google.saved", `Client ID ${v.clientId.slice(0, 16)}...${v.clientSecret ? "; secret replaced" : "; secret unchanged"}`, email);
  });
}

// ---------- File storage ----------

const StorageInput = z.object({
  endpoint: text(400).refine((v) => v === "" || /^https?:\/\//i.test(v), "The endpoint must start with https:// (or be empty for Amazon S3)."),
  region: text(60),
  bucket: text(200).min(1, "The bucket name is required."),
  accessKeyId: text(300).min(1, "The access key ID is required."),
  secretAccessKey: text(400),
  forcePathStyle: z.boolean(),
});

export async function saveStorage(input: z.input<typeof StorageInput>) {
  return run(async () => {
    const email = await admin();
    const v = StorageInput.parse(input);
    await saveSettings("storage", { ...v, region: v.region || "auto" });
    await audit("platform.storage.saved", `Bucket ${v.bucket}${v.endpoint ? ` at ${v.endpoint}` : " (Amazon S3)"}${v.secretAccessKey ? "; secret replaced" : ""}`, email);
  });
}

export async function testStorageConnection() {
  return run<TestResult>(async () => {
    const email = await admin();
    const r = await testStorage();
    await audit("platform.storage.tested", r.ok ? "Connection worked" : `Failed: ${r.message.slice(0, 200)}`, email);
    return r;
  });
}

// ---------- Email ----------

const EmailInput = z
  .object({
    provider: z.enum(["none", "smtp", "sendgrid"]),
    fromName: text(120),
    fromEmail: text(200).refine((v) => v === "" || EMAIL_RE.test(v), "The from-address is not a valid email address."),
    smtpHost: text(200),
    smtpPort: z.coerce.number().int("The SMTP port must be a whole number.").min(1, "The SMTP port must be between 1 and 65535.").max(65535, "The SMTP port must be between 1 and 65535."),
    smtpSecure: z.boolean(),
    smtpUser: text(200),
    smtpPass: text(400),
    sendgridKey: text(400),
  })
  .refine((v) => v.provider === "none" || v.fromEmail !== "", "A from-address is required when email is turned on.")
  .refine((v) => v.provider !== "smtp" || v.smtpHost !== "", "The SMTP host is required.");

export async function saveEmail(input: z.input<typeof EmailInput>) {
  return run(async () => {
    const email = await admin();
    const v = EmailInput.parse(input);
    await saveSettings("email", v);
    await audit("platform.email.saved", `Provider ${v.provider}${v.fromEmail ? `; from ${v.fromEmail}` : ""}`, email);
  });
}

export async function sendTestEmail(to: string) {
  return run<TestResult>(async () => {
    const email = await admin();
    const address = String(to ?? "").trim();
    if (!EMAIL_RE.test(address)) return { ok: false, message: "Enter a valid email address to send the test to." };
    try {
      await sendEmail(address, "Arvo test email", "This is a test email from Arvo.\n\nIf you can read this, email sending is set up correctly.");
      await audit("platform.email.tested", `Test email sent to ${address}`, email);
      return { ok: true, message: `Test email sent to ${address}. Check the inbox (and the spam folder).` };
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message.slice(0, 400) : "The email could not be sent.";
      await audit("platform.email.tested", `Test email to ${address} failed: ${message.slice(0, 200)}`, email);
      return { ok: false, message };
    }
  });
}

// ---------- AI ----------

const AiInput = z.object({
  apiKey: text(400),
  model: z.string().refine((m) => AI_MODELS.some((x) => x.id === m), "Choose a model from the list."),
});

export async function saveAi(input: z.input<typeof AiInput>) {
  return run(async () => {
    const email = await admin();
    const v = AiInput.parse(input);
    await saveSettings("ai", v);
    await audit("platform.ai.saved", `Model ${v.model}${v.apiKey ? "; key replaced" : "; key unchanged"}`, email);
  });
}

export async function testAiConnection() {
  return run<TestResult>(async () => {
    const email = await admin();
    const r = await testAi();
    await audit("platform.ai.tested", r.ok ? "Connection worked" : `Failed: ${r.message.slice(0, 200)}`, email);
    return r;
  });
}

// ---------- Branding, locale, reminders ----------

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD"] as const;

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const BrandingInput = z.object({
  appName: text(60).min(1, "The app name is required."),
  agencyName: text(120),
  logoUrl: text(600).refine((v) => v === "" || /^https?:\/\//i.test(v) || v.startsWith("/"), "The logo URL must start with https:// (or be empty)."),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, "The accent colour must be a hex colour such as #5B6CFF."),
  currency: z.string().refine((c) => (CURRENCIES as readonly string[]).includes(c), "Choose a currency from the list."),
  timezone: z.string().refine(validTimeZone, "Choose a time zone from the list."),
  daysBefore: z.coerce.number().int("Days before deadline must be a whole number.").min(0, "Days before deadline must be between 0 and 30.").max(30, "Days before deadline must be between 0 and 30."),
  notifyOverdue: z.boolean(),
});

export async function saveBranding(input: z.input<typeof BrandingInput>) {
  return run(async () => {
    const email = await admin();
    const v = BrandingInput.parse(input);
    await saveSettings("branding", { appName: v.appName, agencyName: v.agencyName, logoUrl: v.logoUrl, accent: v.accent });
    await saveSettings("locale", { currency: v.currency, timezone: v.timezone });
    await saveSettings("reminders", { daysBefore: v.daysBefore, notifyOverdue: v.notifyOverdue });
    await audit(
      "platform.branding.saved",
      `App name ${v.appName}; accent ${v.accent}; ${v.currency}; ${v.timezone}; remind ${v.daysBefore} day(s) before; overdue alerts ${v.notifyOverdue ? "on" : "off"}`,
      email,
    );
  });
}

// ---------- Agencies ----------

const OrgName = text(120).min(1, "The agency name is required.");
const OrgInput = z.object({
  name: OrgName,
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "The short name may only contain lower-case letters, numbers and single hyphens.")
    .max(40, "The short name is too long."),
});

export async function createOrganization(input: z.input<typeof OrgInput>) {
  return run(async () => {
    const s = await requirePlatform();
    const email = s.user.email;
    const v = OrgInput.parse(input);
    const org = await prisma.organization.create({ data: { name: v.name, slug: v.slug } });
    await createDefaultRoles(org.id);
    await createDefaultChannels(org.id);
    // Someone has to be able to enter the new agency to invite the rest, so its creator becomes its first Admin.
    const adminRole = await prisma.role.findUnique({ where: { organizationId_name: { organizationId: org.id, name: "Admin" } } });
    if (adminRole) await prisma.membership.create({ data: { userId: s.user.id, organizationId: org.id, roleId: adminRole.id } });
    await audit("platform.organization.created", `${v.name} (${v.slug}); ${email} added as its first Admin`, email, org.id);
    return { id: org.id };
  });
}

export async function renameOrganization(id: string, name: string) {
  return run(async () => {
    const email = await admin();
    const next = OrgName.parse(name);
    const before = await prisma.organization.findUnique({ where: { id: String(id) } });
    if (!before) throw new Error("Agency not found");
    await prisma.organization.update({ where: { id: before.id }, data: { name: next } });
    await audit("platform.organization.renamed", `${before.name} -> ${next}`, email, before.id);
  });
}

// ---------- Demo data ----------

export async function removeDemo() {
  return run(async () => {
    const email = await admin();
    await removeDemoData();
    await audit("platform.demo.removed", "Demo brands, people, projects and tasks deleted", email);
  });
}

// ---------- Work limits ----------

const WorkInput = z.object({
  maxInProgress: z.coerce.number().int("Use a whole number.").min(0, "Use a number from 0 to 50.").max(50, "Use a number from 0 to 50."),
  maxPaused: z.coerce.number().int("Use a whole number.").min(0, "Use a number from 0 to 50.").max(50, "Use a number from 0 to 50."),
});

export async function saveWorkLimits(input: z.input<typeof WorkInput>) {
  return run(async () => {
    const email = await admin();
    const v = WorkInput.parse(input);
    await saveSettings("work", v);
    await audit("platform.work.saved", `In progress per person: ${v.maxInProgress || "no limit"}; paused per person: ${v.maxPaused || "no limit"}`, email);
  });
}
