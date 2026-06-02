import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import {
  DOCTRINE_DOMAIN_LABELS,
  DOCTRINE_DOMAINS,
  type DoctrineDomain,
} from "@/lib/governance/doctrine-framework";

export default async function InstitutionalDoctrinePage() {
  const supabase = createClient();
  const { data: sections } = await supabase
    .from("governance_sections")
    .select(
      "slug, title, doctrine_domain, summary, synthesized_body, last_synthesized_at, source_count, doctrine_kind"
    )
    .order("doctrine_domain")
    .order("sort_order");

  const filtered = (sections ?? []).filter(
    (s) => !s.doctrine_kind || s.doctrine_kind === "doctrine"
  );

  const byDomain = new Map<DoctrineDomain, NonNullable<typeof sections>>();
  for (const d of DOCTRINE_DOMAINS) {
    byDomain.set(d, []);
  }
  for (const row of filtered) {
    const domain = (row.doctrine_domain as DoctrineDomain) ?? "governance";
    if (DOCTRINE_DOMAINS.includes(domain)) {
      byDomain.get(domain)!.push(row);
    } else {
      byDomain.get("governance")!.push(row);
    }
  }

  return (
    <div>
      <PageHeader title="Institutional doctrine" />
      <p className="-mt-4 mb-4 max-w-2xl text-base text-slate-500">
        Accumulated wisdom distilled from committee history — distinct from meeting events and
        one-off operational tickets. History remains in Timeline and Meetings; doctrine is how
        the committee operates.
      </p>
      <div className="mb-8 flex flex-wrap gap-3 text-sm">
        <Link href="/governance" className="text-green-700 hover:underline">
          ← Knowledge Base
        </Link>
        <Link href="/governance/bible" className="text-green-700 hover:underline">
          Committee Bible (all sections)
        </Link>
        <Link href="/governance/rebuild-doctrine" className="text-green-700 hover:underline">
          Rebuild doctrine
        </Link>
        <Link href="/chair" className="text-green-700 hover:underline">
          Chair command center
        </Link>
      </div>

      <div className="space-y-10">
        {DOCTRINE_DOMAINS.map((domain) => {
          const list = byDomain.get(domain) ?? [];
          return (
            <section key={domain}>
              <h2 className="mb-3 text-lg font-semibold text-slate-900">
                {DOCTRINE_DOMAIN_LABELS[domain]}
              </h2>
              {list.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No topics seeded yet — run setup seeds and doctrine rebuild.
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {list.map((s) => {
                    const hasDoctrine = Boolean(s.synthesized_body?.trim());
                    return (
                      <li key={s.slug}>
                        <Link
                          href={`/governance/bible/${s.slug}`}
                          className="block rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80 hover:bg-slate-50/80"
                        >
                          <p className="font-medium text-slate-900">{s.title}</p>
                          <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                            {s.summary ?? "—"}
                          </p>
                          <p className="mt-2 text-xs text-slate-400">
                            {hasDoctrine
                              ? `Doctrine · ${s.source_count ?? 0} sources · ${
                                  s.last_synthesized_at
                                    ? new Date(s.last_synthesized_at).toLocaleDateString()
                                    : ""
                                }`
                              : "Needs synthesis"}
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
