#!/usr/bin/env node
// Runs a scheduled job by calling the app from inside its own container.
// Usage: node scripts/jobs.mjs <reminders|snapshots|outbox>
// The shared secret is derived from AUTH_SECRET, so no extra configuration is needed.
import { createHmac } from "node:crypto";

const name = process.argv[2];
if (!name) {
  console.error("Usage: node scripts/jobs.mjs <reminders|snapshots|outbox>");
  process.exit(2);
}
const secret = createHmac("sha256", process.env.AUTH_SECRET ?? "").update("arvo-jobs-v1").digest("hex");
const port = process.env.PORT ?? "3000";
try {
  const res = await fetch(`http://127.0.0.1:${port}/api/jobs/${name}`, { method: "POST", headers: { "x-arvo-job": secret } });
  const text = await res.text();
  console.log(`[jobs] ${name}: ${res.status} ${text}`);
  process.exit(res.ok ? 0 : 1);
} catch (e) {
  console.error(`[jobs] ${name} failed:`, e?.message ?? e);
  process.exit(1);
}
