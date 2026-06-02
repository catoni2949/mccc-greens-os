import Link from "next/link";
import type { ChairCommandCenterData } from "@/lib/operational-memory/chair-command-center";
import { PageHeader } from "@/components/page-header";

export function ChairCommandCenterView({ data }: { data: ChairCommandCenterData }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Chair command center" />
      <p className="-mt-4 text-sm text-slate-600">
        Operational operating system — not the full archive. Institutional doctrine lives in{" "}
        <Link href="/governance/doctrine" className="text-green-700 hover:underline">
          Doctrine
        </Link>
        ; meeting history stays in{" "}
        <Link href="/timeline" className="text-green-700 hover:underline">
          Timeline
        </Link>
        .
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/governance/intelligence" className="text-green-700 hover:underline">
          Governance intelligence
        </Link>
        <Link href="/committee/operations" className="text-green-700 hover:underline">
          Committee operations
        </Link>
        <Link href="/actions" className="text-green-700 hover:underline">
          Actions
        </Link>
      </div>

      {data.panels.length === 0 ? (
        <p className="text-slate-500">No open operational signals right now.</p>
      ) : (
        <div className="space-y-5">
          {data.panels.map((panel) => (
            <section
              key={panel.id}
              className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80"
            >
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{panel.title}</h2>
                {panel.href ? (
                  <Link href={panel.href} className="text-xs text-green-700 hover:underline">
                    View all
                  </Link>
                ) : null}
              </div>
              <ul className="space-y-2">
                {panel.items.map((item, i) => (
                  <li key={`${panel.id}-${i}`}>
                    <Link
                      href={item.href}
                      className="text-sm font-medium text-slate-900 hover:text-green-800"
                    >
                      {item.label}
                    </Link>
                    {item.meta ? (
                      <span className="ml-2 text-xs text-slate-500">{item.meta}</span>
                    ) : null}
                    {item.reason ? (
                      <p className="mt-0.5 text-xs text-slate-500">{item.reason}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="text-center text-xs text-slate-400">
        Updated {new Date(data.generatedAt).toLocaleString()}
      </p>
    </div>
  );
}
