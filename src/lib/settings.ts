import { prisma } from "./db";
import { decrypt, encrypt } from "./crypto";

export const SETTING_DEFAULTS = {
  google: { clientId: "", clientSecret: "" },
  storage: { endpoint: "", region: "auto", bucket: "", accessKeyId: "", secretAccessKey: "", forcePathStyle: false },
  email: {
    provider: "none" as "none" | "smtp" | "sendgrid",
    fromName: "Arvo",
    fromEmail: "",
    smtpHost: "",
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: "",
    smtpPass: "",
    sendgridKey: "",
  },
  ai: { apiKey: "", model: "claude-sonnet-5-5" },
  branding: { appName: "Arvo", agencyName: "", logoUrl: "", accent: "#5B6CFF" },
  locale: { currency: "INR", timezone: "Asia/Kolkata" },
  reminders: { daysBefore: 1, notifyOverdue: true },
  /** Work-in-progress limits per person. 0 means no limit. */
  work: { maxInProgress: 1, maxPaused: 2 },
  /** Phone push through ntfy. Saved per agency (scope = organisation id). */
  push: {
    enabled: false,
    serverUrl: "https://ntfy.sh",
    accessToken: "",
    assigned: true,
    comment: true,
    mention: true,
    approval: true,
    reminder: true,
    completed: true,
    other: true,
  },
};

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type SettingValue<K extends SettingKey> = (typeof SETTING_DEFAULTS)[K];

/** Fields that are never sent back to the browser. */
export const SECRET_FIELDS: Record<SettingKey, string[]> = {
  google: ["clientSecret"],
  storage: ["secretAccessKey"],
  email: ["smtpPass", "sendgridKey"],
  ai: ["apiKey"],
  branding: [],
  locale: [],
  reminders: [],
  work: [],
  push: ["accessToken"],
};

export async function getSettings<K extends SettingKey>(key: K, scope = "platform"): Promise<SettingValue<K>> {
  const defaults = SETTING_DEFAULTS[key];
  try {
    const row = await prisma.setting.findUnique({ where: { scope_key: { scope, key } } });
    if (!row) return { ...defaults };
    const raw = row.encrypted ? decrypt(row.value) : row.value;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return { ...defaults };
  }
}

/** Saves a group. Empty secret fields keep their stored value, unless named in `clear`. */
export async function saveSettings<K extends SettingKey>(key: K, patch: Partial<SettingValue<K>>, scope = "platform", clear: string[] = []) {
  const current = await getSettings(key, scope);
  const next: Record<string, unknown> = { ...current };
  for (const [field, value] of Object.entries(patch)) {
    if (SECRET_FIELDS[key].includes(field) && (value === "" || value == null) && !clear.includes(field)) continue;
    next[field] = value;
  }
  const encrypted = SECRET_FIELDS[key].length > 0;
  const value = encrypted ? encrypt(JSON.stringify(next)) : JSON.stringify(next);
  await prisma.setting.upsert({
    where: { scope_key: { scope, key } },
    create: { scope, key, value, encrypted },
    update: { value, encrypted },
  });
}

/** Version safe to show in a form: secrets replaced by a "has value" flag. */
export async function getMaskedSettings<K extends SettingKey>(key: K, scope = "platform") {
  const s = (await getSettings(key, scope)) as Record<string, unknown>;
  const has: Record<string, boolean> = {};
  for (const f of SECRET_FIELDS[key]) {
    has[f] = Boolean(s[f]);
    s[f] = "";
  }
  return { values: s as SettingValue<K>, has };
}

export async function audit(action: string, detail = "", userEmail?: string | null, organizationId?: string | null) {
  try {
    await prisma.auditLog.create({ data: { action, detail, userEmail: userEmail ?? null, organizationId: organizationId ?? null } });
  } catch {
    /* auditing must never break the request */
  }
}
