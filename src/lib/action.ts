import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { Forbidden } from "./session";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

/** Wraps a server action: turns expected failures into a message and refreshes cached pages on success. */
export async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    const digest = (e as { digest?: string })?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_")) throw e;
    if (e instanceof Forbidden) return { ok: false, error: e.message };
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Please check the form." };
    const code = (e as { code?: string })?.code;
    if (code === "P2002") return { ok: false, error: "That already exists - names, keys and emails must be unique." };
    if (code === "P2003" || code === "P2014") return { ok: false, error: "This is still in use elsewhere, so it cannot be removed." };
    console.error("[arvo] action failed:", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
