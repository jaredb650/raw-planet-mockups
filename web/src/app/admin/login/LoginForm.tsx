"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { Turnstile, resetTurnstile } from "@/components/Turnstile";
import { login, type LoginState } from "./actions";
import a from "@/components/admin/admin.module.css";
import s from "./login.module.css";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, null);
  useEffect(() => {
    if (state?.error) resetTurnstile();
  }, [state]);

  return (
    <form action={action} className={a.form}>
      <input type="hidden" name="next" value={next} />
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
          defaultValue={state?.email ?? ""}
          required
          autoFocus={!state?.email}
          aria-invalid={state?.error ? true : undefined}
          aria-describedby={state?.error ? "login-error" : undefined}
        />
      </div>
      <div className={a.field}>
        <div className={s.labelRow}>
          <label htmlFor="password">Password</label>
          <Link href="/admin/login/forgot" className={s.aside}>
            Forgot password?
          </Link>
        </div>
        <input
          id="password"
          name="password"
          type="password"
          className={a.input}
          autoComplete="current-password"
          required
          autoFocus={Boolean(state?.email)}
          aria-invalid={state?.error ? true : undefined}
          aria-describedby={state?.error ? "login-error" : undefined}
        />
      </div>
      <Turnstile />
      <p id="login-error" role="alert" className={`${a.msg} ${a.msgErr}`} hidden={!state?.error}>
        {state?.error}
      </p>
      <button type="submit" className={`${a.btn} ${a.btnPrimary} ${a.btnBlock}`} disabled={pending} style={{ minHeight: 46 }}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
