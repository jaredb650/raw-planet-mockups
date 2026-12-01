import Link from "next/link";
import { RESET_TTL_MINUTES } from "@/lib/admin-credentials";
import { Mark } from "@/components/admin/Mark";
import { ForgotForm } from "./ForgotForm";
import a from "@/components/admin/admin.module.css";
import s from "../login.module.css";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <div className={`${a.root} ${s.wrap}`}>
      <main className={s.card}>
        <div className={s.brand}>
          <Mark variant="full" size={64} />
          <p className={s.sub}>Studio admin</p>
        </div>
        <h1 className={s.title}>Reset password</h1>
        <p className={s.lede}>Enter the email you sign in with and we&apos;ll send a link to choose a new password. First time here? This sets it up too.</p>
        <ForgotForm minutes={RESET_TTL_MINUTES} />
        <Link href="/admin/login" className={s.back}>
          ← Back to sign in
        </Link>
      </main>
    </div>
  );
}
