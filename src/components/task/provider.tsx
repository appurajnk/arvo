"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TaskPanel } from "./panel";
import { NewTaskDialog, type NewTaskDefaults } from "./new-task";

type AppInfo = { timezone: string; currency: string; userId: string; canCreateTask: boolean; canCreateCampaign: boolean };

type Ctx = AppInfo & {
  openTask: (id: string) => void;
  newTask: (defaults?: NewTaskDefaults) => void;
  /** Shows a message at the bottom of the screen, for example why a move was refused. */
  flash: (message: string) => void;
};

const TaskCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(TaskCtx);
  if (!c) throw new Error("useApp must be used inside AppProvider");
  return c;
}

/** Hosts the task side panel and the new-task dialog so any screen can open them. */
export function AppProvider({ info, children }: { info: AppInfo; children: ReactNode }) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [draft, setDraft] = useState<NewTaskDefaults | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 12000);
    return () => clearTimeout(timer);
  }, [toast]);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // Links such as /tasks?open=<id> (used by notifications and emails) open the panel directly.
  const openParam = params.get("open");
  useEffect(() => {
    if (openParam) setTaskId(openParam);
  }, [openParam]);

  const close = useCallback(() => {
    setTaskId(null);
    if (openParam) {
      const next = new URLSearchParams(params.toString());
      next.delete("open");
      router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  }, [openParam, params, pathname, router]);

  const value = useMemo<Ctx>(() => ({ ...info, openTask: setTaskId, newTask: (d) => setDraft(d ?? {}), flash: setToast }), [info]);

  return (
    <TaskCtx.Provider value={value}>
      {children}
      <TaskPanel taskId={taskId} onClose={close} onOpenTask={setTaskId} />
      {toast && (
        <div role="alert" className="anim-pop tone-rose fixed inset-x-3 bottom-4 z-[90] mx-auto flex max-w-xl items-start gap-3 rounded-2xl px-4 py-3 text-[13px] font-medium">
          <span className="flex-1">{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="shrink-0 rounded-full px-2 font-semibold underline">
            Dismiss
          </button>
        </div>
      )}
      <NewTaskDialog defaults={draft} onClose={() => setDraft(null)} onCreated={(id) => setTaskId(id)} />
    </TaskCtx.Provider>
  );
}
