import Link from "next/link";
import { cn } from "@/lib/utils";

export function ExecutiveSummaryCard({
  title,
  subtitle,
  href,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const body = (
    <div
      className={cn(
        "rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80",
        href && "transition-shadow hover:shadow-md",
        className
      )}
    >
      <div className="mb-4">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
        ) : null}
      </div>
      {children}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block no-underline">
        {body}
      </Link>
    );
  }
  return body;
}
