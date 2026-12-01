import Link from "next/link";
import { emailForResetToken } from "@/lib/admin-account";
import { MIN_PASSWORD_LENGTH } from "@/lib/admin-credentials";
import { Mark } from "@/components/admin/Mark";
import { ResetForm } from "./ResetForm";
import a from "@/components/admin/admin.module.css";
import s from "../login.module.css";

export const metadata = { title: "Choose a new password", referrer: "no-referrer" as const };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const email = token ? await emailForResetToken(token) : null;
  return (
    <div className={`${a.root} ${s.wrap}`}>
      <main className={s.card}>
        <div className={s.brand}>
          <Mark variant="full" size={64} />
          <p className={s.sub}>Studio admin</p>
        </div>
        {email ? (
          <>
            <h1 className={s.title}>Choose a new password</h1>
            <p className={s.lede}>For {email}. Saving it signs out any other device that was logged in.</p>
            <ResetForm token={token} email={email} minLength={MIN_PASSWORD_LENGTH} />
          </>
        ) : (
          <>
            <h1 className={s.title}>That link has expired</h1>
            <p className={s.lede}>Reset links work once and last an hour. Ask for a fresh one and use the newest email.</p>
            <Link href="/admin/login/forgot" className={`${a.btn} ${a.btnPrimary} ${a.btnBlock}`} style={{ minHeight: 46 }}>
              Send a new link
            </Link>
          </>
        )}
        <Link href="/admin/login" className={s.back}>
          ← Back to sign in
        </Link>
      </main>
    </div>
  );
}
