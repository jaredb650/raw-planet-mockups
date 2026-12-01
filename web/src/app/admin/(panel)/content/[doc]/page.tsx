import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getDoc } from "@/lib/cms/docs";
import { getDraftSection, getLegalStatus, getPublishedSection } from "@/lib/cms/store";
import { Workspace } from "@/components/admin/cms/Workspace";

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const doc = getDoc((await params).doc);
  return { title: doc ? `${doc.title} · Website & legal` : "Website & legal" };
}

export default async function ContentDocPage({
  params,
  searchParams,
}: {
  params: Promise<{ doc: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const [{ doc: docId }, sp] = await Promise.all([params, searchParams]);
  const doc = getDoc(docId);
  if (!doc) notFound();

  const [published, draft, legal] = await Promise.all([
    getPublishedSection(doc.section),
    getDraftSection(doc.section),
    doc.legal ? getLegalStatus(doc.section) : Promise.resolve(null),
  ]);
  const focus = typeof sp.focus === "string" ? sp.focus.slice(0, 80) : undefined;

  // Keyed by doc so moving between pages starts from that page's own content.
  return <Workspace key={doc.id} docId={doc.id} published={published} draft={draft} legal={legal} focus={focus} />;
}
