import Link from "next/link";
import styles from "./PageHeader.module.css";

export type Crumb = { name: string; href?: string };

/**
 * Title block for inner pages: breadcrumb, eyebrow, big display title, lede and an optional side slot.
 * The owner may leave the eyebrow, title or lede empty; an empty one is left out.
 */
export function PageHeader({
  title,
  eyebrow,
  lede,
  crumbs,
  children,
  aside,
  tone = "plain",
  id = "page-title",
  cms,
}: {
  title: React.ReactNode;
  eyebrow?: string;
  lede?: React.ReactNode;
  crumbs?: Crumb[];
  children?: React.ReactNode;
  aside?: React.ReactNode;
  tone?: "plain" | "mist" | "ink" | "accent";
  id?: string;
  /** Editor preview marker (see lib/cms/docs.ts). */
  cms?: string;
}) {
  // With no title, the page keeps one main heading for screen readers and search engines: its breadcrumb name.
  const spokenTitle = crumbs?.[crumbs.length - 1]?.name;
  return (
    <header className={styles.head} data-tone={tone} data-band="purple" data-cms={cms}>
      <div className={`wrap ${styles.grid}`} data-aside={aside ? "" : undefined}>
        <div className={styles.copy}>
          {crumbs?.length ? <Breadcrumbs crumbs={crumbs} /> : null}
          {eyebrow ? <p className={`eyebrow ${styles.eyebrow}`}>{eyebrow}</p> : null}
          {title ? (
            <h1 id={id} className={styles.title}>
              {title}
            </h1>
          ) : spokenTitle ? (
            <h1 id={id} className="sr-only">
              {spokenTitle}
            </h1>
          ) : null}
          {lede ? <p className={`lede ${styles.lede}`}>{lede}</p> : null}
          {children}
        </div>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </div>
    </header>
  );
}

/** "Home / … / Current" trail. The last crumb (no href) is the current page. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.crumbs}>
      <ol>
        <li>
          <Link href="/">Home</Link>
        </li>
        {crumbs.map((c) => (
          <li key={c.name}>{c.href ? <Link href={c.href}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}
