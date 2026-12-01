import type { Metadata } from "next";
import Link from "next/link";
import { WAIVER_COPY, type WaiverLang } from "@/lib/waiver";
import { getWaiverContent } from "@/lib/site-content-view";
import styles from "./[code]/waiver.module.css";

export const metadata: Metadata = {
  title: "Participation release",
  description: "What to expect at a Raw Planet session: studio care, ordinary risks, and how photos and recording work.",
  alternates: { canonical: "/waiver" },
  robots: { index: false, follow: true },
};

/**
 * The participation release, to read and share. Guests agree to it with a box at checkout, and booking
 * emails link here so the rest of a group can see what the person who booked agreed to. Nothing is signed here.
 */
export default async function ReleasePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const lang: WaiverLang = sp.lang === "es" ? "es" : "en";
  const c = (await getWaiverContent())[lang];
  const other = lang === "es" ? "en" : "es";
  return (
    <section className={styles.page} aria-labelledby="release-title" lang={lang}>
      <div className="wrap-narrow">
        <p className="eyebrow">{lang === "es" ? "Antes de tu sesión" : "Before your session"}</p>
        <h1 id="release-title" className={styles.title}>
          {c.title}
        </h1>
        <p className="lede">
          {lang === "es"
            ? "Quien reserva acepta esto al pagar, por sí y por su grupo. No hay nada que firmar: léelo y, si vienes con más personas, compárteselo."
            : "Whoever books agrees to this at checkout, for themselves and their group. There's nothing to sign: have a read, and if you're bringing others, pass it on."}
        </p>
        <p className={styles.lang}>
          <Link href={`/waiver?lang=${other}`} hrefLang={other} lang={other} className="link">
            {WAIVER_COPY[lang].ui.otherLang}
          </Link>
        </p>
        <div className={styles.card}>
          <div className={styles.doc} style={{ marginBottom: 0 }}>
            <h2>{c.intro}</h2>
            {[...c.sections, c.recording, c.minor].map((s) => (
              <section key={s.heading}>
                <h3>{s.heading}</h3>
                <p>{s.body}</p>
              </section>
            ))}
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 20 }}>
          {lang === "es" ? "¿Preguntas? " : "Questions? "}
          <Link href="/contact" className="link">
            {WAIVER_COPY[lang].ui.contact}
          </Link>
        </p>
      </div>
    </section>
  );
}
