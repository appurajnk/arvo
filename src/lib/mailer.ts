import nodemailer from "nodemailer";
import sgMail from "@sendgrid/mail";
import { prisma } from "./db";
import { getSettings } from "./settings";

export async function emailEnabled(): Promise<boolean> {
  const s = await getSettings("email");
  return s.provider !== "none" && Boolean(s.fromEmail);
}

/** Sends immediately through the configured provider. Throws on failure. */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const s = await getSettings("email");
  if (s.provider === "none") throw new Error("Email is turned off.");
  if (!s.fromEmail) throw new Error("A from-address is required.");
  const html = `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;color:#23221f">${escapeHtml(text).replace(/\n/g, "<br>")}</div>`;
  if (s.provider === "smtp") {
    if (!s.smtpHost) throw new Error("SMTP host is required.");
    const transport = nodemailer.createTransport({
      host: s.smtpHost,
      port: Number(s.smtpPort) || 587,
      secure: Boolean(s.smtpSecure),
      auth: s.smtpUser ? { user: s.smtpUser, pass: s.smtpPass } : undefined,
    });
    await transport.sendMail({ from: { name: s.fromName || "Arvo", address: s.fromEmail }, to, subject, text, html });
    return;
  }
  if (!s.sendgridKey) throw new Error("SendGrid API key is required.");
  sgMail.setApiKey(s.sendgridKey);
  await sgMail.send({ to, from: { name: s.fromName || "Arvo", email: s.fromEmail }, subject, text, html });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

export async function queueEmail(toEmail: string, subject: string, body: string, dedupeKey?: string) {
  if (!(await emailEnabled())) return;
  try {
    await prisma.emailOutbox.create({ data: { toEmail, subject, body, dedupeKey: dedupeKey ?? null } });
  } catch {
    /* duplicate dedupeKey - already queued */
  }
}

/** Sends queued emails. Called by the scheduled "outbox" job. */
export async function processOutbox(limit = 50): Promise<{ sent: number; failed: number }> {
  if (!(await emailEnabled())) return { sent: 0, failed: 0 };
  const rows = await prisma.emailOutbox.findMany({
    where: { status: "PENDING", attempts: { lt: 5 } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    try {
      await sendEmail(r.toEmail, r.subject, r.body);
      await prisma.emailOutbox.update({ where: { id: r.id }, data: { status: "SENT", sentAt: new Date(), attempts: { increment: 1 } } });
      sent++;
    } catch (e) {
      const attempts = r.attempts + 1;
      await prisma.emailOutbox.update({
        where: { id: r.id },
        data: { attempts, status: attempts >= 5 ? "FAILED" : "PENDING", error: e instanceof Error ? e.message.slice(0, 500) : "error" },
      });
      failed++;
    }
  }
  return { sent, failed };
}
