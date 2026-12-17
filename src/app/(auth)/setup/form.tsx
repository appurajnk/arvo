"use client";

import { useActionState } from "react";
import { completeSetup } from "@/app/actions/setup";
import { Button, Field } from "@/components/ui/core";

export function SetupForm() {
  const [state, action, pending] = useActionState(completeSetup, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <Field label="Platform admin email" required help="The email address this installation was set up with (PLATFORM_ADMIN_EMAIL). It confirms you are the person installing Arvo. This is also the Google account you will sign in with first.">
        <input name="email" type="email" className="field" required autoComplete="email" spellCheck={false} />
      </Field>
      <Field label="Google client ID" required help="Looks like 1234567890-abc…apps.googleusercontent.com">
        <input name="clientId" className="field" required autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Google client secret" required help="secretField">
        <input name="clientSecret" type="password" className="field" required autoComplete="off" />
      </Field>
      {state?.error && (
        <p role="alert" className="tone-rose rounded-2xl px-4 py-2.5 text-[13px] font-medium">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save and continue to sign in"}
      </Button>
    </form>
  );
}
