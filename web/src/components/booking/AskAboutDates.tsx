"use client";

import { Turnstile, resetTurnstile, turnstileToken } from "@/components/Turnstile";
import { useId, useState, type FormEvent } from "react";
import type { PublicExperience } from "@/lib/queries/public";
import { fromPriceLabel, groupHint } from "./format";
import styles from "./booking.module.css";

type State = { status: "idle" | "sending" | "error"; error?: string; field?: string } | { status: "done"; email: string };

/**
 * Stands in for the calendar while an experience's online booking is switched off (its dates aren't set yet).
 * Sends a "dates" inquiry to the same inbox as the contact and group forms, so the host can see who is waiting
 * and book a session by hand.
 */
export function AskAboutDates({ experience }: { experience: PublicExperience }) {
  const id = useId();
  const [state, setState] = useState<State>({ status: "idle" });
  const err = state.status === "error" ? state : null;
  const invalid = (f: string) => (err?.field === f ? true : undefined);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    const name = get("name");
    const email = get("email");
    if (!name) return setState({ status: "error", field: "name", error: "Please add your name." });
    if (!/^\S+@\S+\.\S+$/.test(email)) return setState({ status: "error", field: "email", error: "Please check your email address." });
    setState({ status: "sending" });
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "dates",
          name,
          email,
          experience: experience.slug,
          preferredDate: get("preferredDate"),
          groupSize: get("groupSize"),
          // The inbox needs something to show even when the guest leaves the note empty.
          message: get("message") || `Asking about dates for the ${experience.name}.`,
          website: get("website"),
          turnstileToken: await turnstileToken(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; field?: string };
      if (!res.ok || !data.ok) {
        resetTurnstile();
        return setState({ status: "error", error: data.error ?? "Something went wrong. Please try again.", field: data.field });
      }
      setState({ status: "done", email });
    } catch {
      setState({ status: "error", error: "We couldn't reach the server. Check your connection and try again." });
    }
  }

  return (
    <>
      <div className={styles.askIntro}>
        <h3 className={styles.askTitle}>Ask about {experience.shortName.toLowerCase()} dates</h3>
        <p>
          We&rsquo;re setting the calendar for this one now. Tell us roughly when you&rsquo;d like to come and how many of you, and Alex will write
          back personally.
        </p>
        <ul className={styles.askPoints}>
          <li>
            {fromPriceLabel(experience)} · {groupHint(experience)}
          </li>
          <li>Nothing to pay today</li>
          <li>You&rsquo;ll be first to hear when dates open</li>
        </ul>
      </div>

      <div className={styles.side}>
        {state.status === "done" ? (
          <div className={styles.askDone} role="status">
            <strong>Got it. Thank you!</strong>
            <p>
              Alex usually replies within a day, in English or Spanish. We&rsquo;ve sent a confirmation to {state.email}; if it&rsquo;s not there,
              check your spam folder.
            </p>
          </div>
        ) : (
          <form className={styles.askForm} noValidate onSubmit={submit} onInput={() => err && setState({ status: "idle" })}>
            <div className={styles.askRow}>
              <div className="field">
                <label htmlFor={`${id}-name`}>Your name</label>
                <input id={`${id}-name`} name="name" className="input" autoComplete="name" aria-invalid={invalid("name")} />
              </div>
              <div className="field">
                <label htmlFor={`${id}-email`}>Email</label>
                <input
                  id={`${id}-email`}
                  name="email"
                  type="email"
                  inputMode="email"
                  className="input"
                  autoComplete="email"
                  aria-invalid={invalid("email")}
                />
              </div>
            </div>
            <div className={styles.askRow}>
              <div className="field">
                <label htmlFor={`${id}-size`}>How many people?</label>
                <input
                  id={`${id}-size`}
                  name="groupSize"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500}
                  className="input"
                  aria-invalid={invalid("groupSize")}
                />
              </div>
              <div className="field">
                <label htmlFor={`${id}-date`}>When would suit you?</label>
                <input id={`${id}-date`} name="preferredDate" className="input" maxLength={80} placeholder="e.g. a weekend in January" />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${id}-msg`}>
                Anything else? <span className="muted">(optional)</span>
              </label>
              <textarea id={`${id}-msg`} name="message" className={`textarea ${styles.askNote}`} rows={2} maxLength={4000} />
            </div>
            <input name="website" tabIndex={-1} autoComplete="off" className={styles.hp} aria-hidden="true" />
            {err ? (
              <p className="notice notice--danger" role="alert">
                {err.error}
              </p>
            ) : null}
            <Turnstile />
            <button type="submit" className={`btn btn--accent btn--block ${styles.cta}`} disabled={state.status === "sending"}>
              {state.status === "sending" ? "Sending…" : "Ask about dates"}
            </button>
            <p className={styles.fine}>No payment now. Alex replies personally, usually within a day.</p>
          </form>
        )}
      </div>
    </>
  );
}
