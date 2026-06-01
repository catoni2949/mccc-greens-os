"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { PRIMARY_NAV, navItemActive } from "@/lib/navigation";
import { APP_PRODUCT_NAME, CLUB_NAME } from "@/lib/club-branding";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  compact,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium no-underline transition-colors",
        active
          ? "bg-slate-900 text-white"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        compact && "min-w-0 flex-1 flex-col gap-1 px-1 py-2 text-[10px]"
      )}
    >
      <Icon
        className={cn("size-5 shrink-0", compact && "size-5")}
        aria-hidden
      />
      <span className={cn(compact && "truncate")}>{label}</span>
    </Link>
  );
}

export function AppShell({
  children,
  userEmail,
}: {
  children: React.ReactNode;
  userEmail?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const initials =
    userEmail?.slice(0, 2).toUpperCase() ?? "MG";

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f2f2f7] md:flex-row">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-slate-200/80 bg-[#f2f2f7] md:flex md:flex-col">
        <div className="px-5 py-6">
          <p className="text-xl font-semibold tracking-tight text-slate-900">
            {APP_PRODUCT_NAME}
          </p>
          <p className="text-xs text-slate-500">{CLUB_NAME}</p>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3 pb-4">
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={navItemActive(pathname, item.matchPrefixes)}
            />
          ))}
        </nav>
      </aside>

      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-between border-b border-slate-200/80 bg-[#f2f2f7]/90 px-4 backdrop-blur-md md:hidden">
          <Sheet>
            <SheetTrigger
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/80"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-56 bg-[#f2f2f7] p-0">
              <SheetHeader className="px-5 py-6 text-left">
                <SheetTitle className="text-left">
                  <span className="block text-xl font-semibold">{APP_PRODUCT_NAME}</span>
                  <span className="mt-1 block text-xs font-normal text-slate-500">
                    {CLUB_NAME}
                  </span>
                </SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-0.5 px-3">
                {PRIMARY_NAV.map((item) => (
                  <NavLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    icon={item.icon}
                    active={navItemActive(pathname, item.matchPrefixes)}
                  />
                ))}
              </nav>
            </SheetContent>
          </Sheet>
          <span className="font-semibold text-slate-900">{APP_PRODUCT_NAME}</span>
          <DropdownMenu>
            <DropdownMenuTrigger className="rounded-full outline-none">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-slate-200 text-slate-700 text-xs">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {userEmail && (
                <DropdownMenuItem disabled className="text-slate-500">
                  {userEmail}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={signOut}>
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <header className="hidden h-12 items-center justify-end border-b border-slate-200/80 bg-[#f2f2f7]/90 px-6 backdrop-blur-md md:flex">
          <DropdownMenu>
            <DropdownMenuTrigger className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-slate-200 text-slate-700 text-xs">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {userEmail && (
                <DropdownMenuItem disabled className="text-slate-500">
                  {userEmail}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={signOut}>
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="flex-1 overflow-auto px-4 py-6 pb-24 md:px-8 md:pb-8">
          {children}
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-slate-200/80 bg-[#f2f2f7]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-1 backdrop-blur-md md:hidden"
          aria-label="Primary"
        >
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={navItemActive(pathname, item.matchPrefixes)}
              compact
            />
          ))}
        </nav>
      </div>
    </div>
  );
}
