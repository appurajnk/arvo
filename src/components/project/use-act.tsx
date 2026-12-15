"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Result } from "@/lib/action";

/** Runs a server action, keeps its error message and refreshes the page data on success. */
export function useAct() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function act<T>(fn: () => Promise<Result<T>>, onOk?: (data: T) => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onOk?.(res.data);
      router.refresh();
    });
  }

  return { pending, error, setError, act };
}

export function ErrorNote({ children }: { children: string | null | undefined }) {
  if (!children) return null;
  return (
    <p role="alert" className="tone-rose rounded-2xl px-4 py-2.5 text-[13px] font-medium">
      {children}
    </p>
  );
}
