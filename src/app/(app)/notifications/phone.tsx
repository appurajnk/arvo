"use client";

import { ChevronDown, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { resetMyTopicAction, setMyPushAction, startPairingAction, testMyPushAction } from "@/app/actions/push";
import { Check, CopyBlock, Notice, useAction } from "@/components/admin/kit";
import { Badge, Button, Card } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";

type Props = { available: boolean; canManage: boolean; server: string; topic: string | null; enabled: boolean };
type Pairing = { code: string; qr: string; pairUrl: string; until: number };

/** Lets each person connect their own phone to receive alerts through the ntfy app. */
export function PhoneCard({ available, canManage, server, topic, enabled }: Props) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [left, setLeft] = useState(0);
  const { pending, msg, go } = useAction();
  const host = server.replace(/^https:\/\//, "");
  const status = !available ? "Not available" : !topic ? "Not set up" : enabled ? "On" : "Off";

  // Count the code down, and drop it when it expires.
  useEffect(() => {
    if (!pairing) return;
    const tick = () => {
      const s = Math.max(0, Math.round((pairing.until - Date.now()) / 1000));
      setLeft(s);
      if (!s) setPairing(null);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [pairing]);

  const getCode = () =>
    go(() => startPairingAction(), (d) => {
      setPairing({ code: d.code, qr: d.qr, pairUrl: d.pairUrl, until: Date.now() + d.minutes * 60_000 });
    });

  return (
    <Card className="mb-5">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2.5 text-left">
        <Smartphone size={18} aria-hidden />
        <span className="font-display text-[15px] font-semibold">Notifications on your phone</span>
        <Badge tone={status === "On" ? "mint" : status === "Off" ? "butter" : "sand"}>{status}</Badge>
        <span className="flex-1" />
        <ChevronDown size={16} className={open ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          {!available ? (
            <p className="text-muted">
              Phone notifications are switched off for this agency.{" "}
              {canManage ? (
                <Link href="/admin/push" className="font-semibold text-ink underline">
                  Switch them on in Phone notifications.
                </Link>
              ) : (
                "Ask an agency admin to switch them on."
              )}
            </p>
          ) : (
            <>
              <p className="flex items-center gap-1.5 text-muted">
                Get your alerts as push notifications through ntfy, a free app for iPhone and Android. <InfoTip help="pushMine" label="How phone notifications work" />
              </p>

              {pairing ? (
                <div className="flex flex-wrap items-center gap-5 rounded-3xl bg-bg p-4">
                  <div className="h-[168px] w-[168px] shrink-0 overflow-hidden rounded-2xl bg-white p-1" role="img" aria-label="QR code that opens the pairing page with your code filled in" dangerouslySetInnerHTML={{ __html: pairing.qr }} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-[13.5px]">
                      <b>On your phone</b>, scan the QR code with the camera, or open <b className="break-all">{pairing.pairUrl}</b> and enter this code:
                    </p>
                    <p className="font-display flex items-center gap-2 text-[34px] font-semibold leading-none tracking-[0.18em] tabular-nums" aria-label={`Pairing code ${pairing.code.split("").join(" ")}`}>
                      {pairing.code.slice(0, 3)} {pairing.code.slice(3)}
                      <InfoTip help="pairCode" label="About the pairing code" />
                    </p>
                    <p className="text-[12.5px] text-muted" aria-live="off">
                      Works once. Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}. The phone page then walks you through the ntfy app.
                    </p>
                  </div>
                </div>
              ) : (
                <Button disabled={pending} onClick={getCode}>
                  {pending ? "Preparing…" : topic ? "Connect a phone (get a code)" : "Set up my phone"}
                </Button>
              )}

              {topic && (
                <>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <Button size="sm" variant="soft" disabled={pending || !enabled} onClick={() => go(() => testMyPushAction(), (text) => ({ ok: true, text }))}>
                      Send a test to my phone
                    </Button>
                    <Check checked={enabled} disabled={pending} onChange={(x) => go(() => setMyPushAction(x))}>
                      Send my alerts to my phone
                    </Check>
                  </div>

                  <div>
                    <button type="button" aria-expanded={manual} onClick={() => setManual((v) => !v)} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-ink">
                      <ChevronDown size={14} className={manual ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
                      Set up by hand instead
                    </button>
                    {manual && (
                      <div className="mt-2.5 space-y-2.5 text-[13px]">
                        <p className="flex items-center gap-1.5 text-muted">
                          In the ntfy app tap <b className="text-ink">+</b> and enter this topic name
                          {host !== "ntfy.sh" && (
                            <>
                              , with <b className="text-ink">Use another server</b> set to <b className="text-ink">{server}</b>
                            </>
                          )}
                          . <InfoTip help="pushTopic" label="About your private topic" />
                        </p>
                        <CopyBlock value={topic} label="Copy topic" />
                        <button
                          type="button"
                          disabled={pending}
                          className="text-[12.5px] font-semibold text-muted underline hover:text-ink"
                          onClick={() => {
                            if (window.confirm("Create a new private topic? Phones connected to the old one stop receiving alerts until you connect them again.")) {
                              setPairing(null);
                              go(() => resetMyTopicAction(), "New topic created. Connect your phone again.");
                            }
                          }}
                        >
                          Create a new topic
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          <Notice msg={msg} />
        </div>
      )}
    </Card>
  );
}
