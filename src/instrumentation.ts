export async function register() {
  // Written as a positive check so the bundler drops this branch (and its Node-only imports)
  // from the edge build used by middleware.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    try {
      const { ensureBootstrap } = await import("./lib/seed");
      await ensureBootstrap();
    } catch (e) {
      console.error("[arvo] Bootstrap failed:", e);
    }
  }
}
