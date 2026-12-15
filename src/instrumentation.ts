export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    const { ensureBootstrap } = await import("./lib/seed");
    await ensureBootstrap();
  } catch (e) {
    console.error("[arvo] Bootstrap failed:", e);
  }
}
