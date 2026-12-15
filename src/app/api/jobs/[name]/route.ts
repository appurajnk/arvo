import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { jobSecret } from "@/lib/crypto";
import { runJob } from "@/lib/jobs";

export const dynamic = "force-dynamic";

/** Called only by scripts/jobs.mjs from inside the container, with a secret derived from AUTH_SECRET. */
export async function POST(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const given = Buffer.from(req.headers.get("x-arvo-job") ?? "");
  const expected = Buffer.from(jobSecret());
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const { name } = await params;
    return NextResponse.json({ ok: true, result: await runJob(name) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "failed" }, { status: 400 });
  }
}
