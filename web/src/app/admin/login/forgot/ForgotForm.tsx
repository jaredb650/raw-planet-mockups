"use client";

import { useActionState, useEffect } from "react";
import { Turnstile, resetTurnstile } from "@/components/Turnstile";
import { requestPasswordReset, type ForgotState } from "../actions";
import a from "@/components/admin/admin.module.css";
import s from "../login.module.css";

export function ForgotForm({ minutes }: { minutes: number }) {
  const [state, action, pending] = useActionState<ForgotState, FormData>(requestPasswordReset, null);
  useEffect(() => {
    if (state?.error) resetTurnstile();
  }, [state]);

  if (state?.sent) {
    return (
      <div className={s.notice} role="status">
        <strong>Check your inbox</strong>
        If that email belongs to an admin, a link to set a new password is on its way. It works once, for {minutes} minutes. Nothing after a
        couple of minutes? Look in spam, then try again.
      </div>
    );
  }

  return (
    <form action={action} className={a.form}>
      <div className={a.field}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          className={a.input}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          aria-invalid={state?.error ? true : undefined}
          aria-describedby={state?.error ? "forgot-error" : undefined}
        />
      </div>
      <Turnstile />
      <p id="forgot-error" role="alert" className={`${a.msg} ${a.msgErr}`} hidden={!state?.error}>
        {state?.error}
      </p>
      <button type="submit" className={`${a.btn} ${a.btnPrimary} ${a.btnBlock}`} disabled={pending} style={{ minHeight: 46 }}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
    </form>
  );
}
