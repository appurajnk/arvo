"use client";

import { ChevronDown, Smartphone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { connectPhoneAction, resetMyTopicAction, setMyPushAction, testMyPushAction } from "@/app/actions/push";
import { Check, CopyBlock, Notice, useAction } from "@/components/admin/kit";
import { Badge, Button, Card, SectionTitle } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";

type Props = { available: boolean; canManage: boolean; server: string; topic: string | null; enabled: boolean; qr: string | null };

const ANDROID = "https://play.google.com/store/apps/details?id=io.heckel.ntfy";
const IOS = "https://apps.apple.com/us/app/ntfy/id1625396347";

/** Lets each person connect their own phone to receive alerts through the ntfy app. */
export function PhoneCard({ available, canManage, server, topic, enabled, qr }: Props) {
  const [open, setOpen] = useState(false);
  const { pending, msg, go } = useAction();
  const host = server.replace(/^https:\/\//, "");
  const publicServer = host === "ntfy.sh";
  const status = !available ? "Not available" : !topic ? "Not set up" : enabled ? "On" : "Off";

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
          ) : !topic ? (
            <>
              <p className="text-muted">Get your Arvo alerts as push notifications through ntfy, a free app for iPhone and Android. It takes about a minute.</p>
              <Button disabled={pending} onClick={() => go(() => connectPhoneAction())}>
                {pending ? "Preparing…" : "Set up my phone"}
              </Button>
            </>
          ) : (
            <>
              <ol className="space-y-4 text-[13.5px]">
                <li>
                  <p className="font-semibold">1. Install the ntfy app on your phone</p>
                  <p className="mt-1 flex flex-wrap gap-2">
                    <a href={ANDROID} target="_blank" rel="noopener noreferrer" className="rounded-full bg-bg px-3 py-1.5 text-[12.5px] font-semibold hover:opacity-80">
                      Android - Google Play
                    </a>
                    <a href={IOS} target="_blank" rel="noopener noreferrer" className="rounded-full bg-bg px-3 py-1.5 text-[12.5px] font-semibold hover:opacity-80">
                      iPhone - App Store
                    </a>
                  </p>
                </li>
                <li>
                  <p className="flex items-center gap-1.5 font-semibold">
                    2. Subscribe the app to your private topic <InfoTip help="pushTopic" label="About your private topic" />
                  </p>
                  <p className="mt-1 text-muted">
                    In the ntfy app tap <b className="text-ink">+</b> (Subscribe to topic) and enter this topic name exactly.
                    {!publicServer && (
                      <>
                        {" "}
                        Turn on <b className="text-ink">Use another server</b> and enter <b className="text-ink">{server}</b>.
                      </>
                    )}
                  </p>
                  <div className="mt-2">
                    <CopyBlock value={topic} label="Copy topic" />
                  </div>
                  {qr && (
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <div className="h-[168px] w-[168px] shrink-0 overflow-hidden rounded-2xl bg-white p-1" role="img" aria-label="QR code that opens your topic" dangerouslySetInnerHTML={{ __html: qr }} />
                      <div className="min-w-0 flex-1 space-y-2 text-[12.5px] text-muted">
                        <p>Or scan this with your phone&apos;s camera to open your topic, then choose Subscribe. On Android it opens straight in the ntfy app; on iPhone it may open in the browser, in which case type the topic name into the app instead.</p>
                        <p>
                          Reading this on your phone?{" "}
                          <a href={`ntfy://${host}/${topic}`} className="font-semibold text-ink underline">
                            Open in the ntfy app
                          </a>{" "}
                          (Android).
                        </p>
                      </div>
                    </div>
                  )}
                </li>
                <li>
                  <p className="font-semibold">3. Check that it works</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <Button size="sm" disabled={pending || !enabled} onClick={() => go(() => testMyPushAction(), (text) => ({ ok: true, text }))}>
                      {pending ? "Sending…" : "Send a test to my phone"}
                    </Button>
                  </div>
                </li>
              </ol>

              <Notice msg={msg} />

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
                <Check checked={enabled} disabled={pending} onChange={(x) => go(() => setMyPushAction(x))}>
                  Send my alerts to my phone
                </Check>
                <button
                  type="button"
                  disabled={pending}
                  className="text-[12.5px] font-semibold text-muted underline hover:text-ink"
                  onClick={() => {
                    if (window.confirm("Create a new private topic? Your phone stops receiving alerts until you subscribe to the new topic.")) go(() => resetMyTopicAction(), "New topic created. Subscribe to it in the ntfy app.");
                  }}
                >
                  Create a new topic
                </button>
              </div>
            </>
          )}
          {!available || !topic ? <Notice msg={msg} /> : null}
          <SectionTitle className="!mb-0 !text-[12px] font-normal text-faint" help="pushMine">
            How this works
          </SectionTitle>
        </div>
      )}
    </Card>
  );
}
