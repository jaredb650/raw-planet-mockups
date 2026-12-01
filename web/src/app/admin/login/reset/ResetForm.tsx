"use client";

import { useActionState } from "react";
import { resetPassword, type ResetState } from "../actions";
import a from "@/components/admin/admin.module.css";

export function ResetForm({ token, email, minLength }: { token: string; email: string; minLength: number }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, null);
  return (
    <form action={action} className={a.form}>
      <input type="hidden" name="token" value={token} />
      {/* Lets password managers file the new password under the right account. */}
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <div className={a.field}>
        <label htmlFor="password">New password</label>
        <input
          id="password"
          name="password"
          type="password"
          className={a.input}
          autoComplete="new-password"
          minLength={minLength}
          required
          autoFocus
          aria-describedby="reset-hint"
          aria-invalid={state?.error ? true : undefined}
        />
        <p id="reset-hint" className={a.hint}>
          At least {minLength} characters. A few random words work well.
        </p>
      </div>
      <div className={a.field}>
        <label htmlFor="confirm">Type it again</label>
        <input id="confirm" name="confirm" type="password" className={a.input} autoComplete="new-password" minLength={minLength} required />
      </div>
      <p role="alert" className={`${a.msg} ${a.msgErr}`} hidden={!state?.error}>
        {state?.error}
      </p>
      <button type="submit" className={`${a.btn} ${a.btnPrimary} ${a.btnBlock}`} disabled={pending} style={{ minHeight: 46 }}>
        {pending ? "Saving…" : "Save password and sign in"}
      </button>
    </form>
  );
}
