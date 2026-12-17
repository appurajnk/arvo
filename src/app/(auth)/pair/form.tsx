"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { redeemPairCode, type PairResult } from "@/app/actions/pair";
import { Button, Field, buttonClass } from "@/components/ui/core";

const ANDROID = "https://play.google.com/store/apps/details?id=io.heckel.ntfy";
const IOS = "https://apps.apple.com/us/app/ntfy/id1625396347";

type Paired = Extract<PairResult, { ok: true }>;

/** Step 1: type the code from Arvo. Step 2: hand the private topic to the ntfy app. */
export function PairForm({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [paired, setPaired] = useState<Paired | null>(null);
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState<"android" | "ios" | "other">("other");
  const [pending, start] = useTransition();

  useEffect(() => {
    const ua = navigator.userAgent;
    setPhone(/android/i.test(ua) ? "android" : /iphone|ipad|ipod/i.test(ua) ? "ios" : "other");
  }, []);

  const submit = (value: string) => {
    setError(null);
    start(async () => {
      const res = await redeemPairCode(value);
      if (res.ok) setPaired(res);
      else setError(res.error);
    });
  };

  if (!paired) {
    return (
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(code);
        }}
      >
        <p className="text-muted">Enter the 6-digit code shown in Arvo on your computer, under Notifications → Notifications on your phone.</p>
        <Field label="Pairing code" required help="pairCode">
          <input
            className="field text-center font-display !text-[26px] font-semibold tracking-[0.3em] tabular-nums"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="000000"
            required
            autoFocus
            aria-label="6-digit pairing code"
          />
        </Field>
        {error && (
          <p role="alert" className="tone-rose rounded-2xl px-4 py-2.5 text-[13px] font-medium">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending || code.length !== 6} className="w-full">
          {pending ? "Checking…" : "Continue"}
        </Button>
      </form>
    );
  }

  const custom = paired.host !== "ntfy.sh";
  const copy = () =>
    void navigator.clipboard?.writeText(paired.topic).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  const openInApp = (
    <a href={`ntfy://${paired.host}/${paired.topic}?display=${encodeURIComponent(paired.appName)}`} className={buttonClass("primary", "md", "w-full")}>
      Open in the ntfy app
    </a>
  );
  const copyTopic = (
    <button type="button" onClick={copy} className={buttonClass(phone === "ios" ? "primary" : "soft", "md", "w-full")}>
      {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy my topic"}
    </button>
  );

  return (
    <div className="mt-4 space-y-5 text-[13.5px]">
      <p role="status" className="tone-mint rounded-2xl px-4 py-2.5 font-medium">
        Code accepted. Two more steps on this phone.
      </p>
      <div>
        <p className="font-semibold">1. Install the ntfy app</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {phone !== "ios" && (
            <a href={ANDROID} target="_blank" rel="noopener noreferrer" className={buttonClass("soft", "sm")}>
              Android - Google Play
            </a>
          )}
          {phone !== "android" && (
            <a href={IOS} target="_blank" rel="noopener noreferrer" className={buttonClass("soft", "sm")}>
              iPhone - App Store
            </a>
          )}
        </div>
        <p className="mt-1.5 text-[12.5px] text-faint">Already installed? Skip this step. Keep this page open while you install.</p>
      </div>
      <div>
        <p className="font-semibold">2. Subscribe to your alerts</p>
        {phone !== "ios" && (
          <div className="mt-2">
            {openInApp}
            <p className="mt-1.5 text-[12.5px] text-muted">Android: this opens the ntfy app and subscribes you. Nothing to type.</p>
          </div>
        )}
        <div className="mt-3">
          {copyTopic}
          <p className="mt-1.5 text-[12.5px] text-muted">
            {phone === "android" ? "If the button above does nothing: copy" : "Copy"} your topic, open the ntfy app, tap <b className="text-ink">+</b> and paste it as the topic name
            {custom ? (
              <>
                . Turn on <b className="text-ink">Use another server</b> and enter <b className="break-all text-ink">{paired.server}</b>
              </>
            ) : null}
            , then tap Subscribe.
          </p>
          <code className="mt-2 block select-all break-all rounded-xl bg-field px-3 py-2 text-center text-[13px] text-ink">{paired.topic}</code>
        </div>
      </div>
      <p className="text-[12.5px] text-faint">
        Then press &quot;Send a test to my phone&quot; in Arvo on your computer. Your topic is private: anyone who has it can read your alerts, so do not share this screen.
      </p>
    </div>
  );
}
