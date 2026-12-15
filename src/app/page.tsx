import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

export default async function Home() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.active) redirect("/select-persona");
  redirect(s.active.kind === "platform" ? "/platform" : "/dashboard");
}
