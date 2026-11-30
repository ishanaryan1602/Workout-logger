"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Home, Dumbbell, CalendarDays, History, Settings } from "lucide-react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/auth-provider";
import { TopNav } from "@/components/top-nav";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const navigation = [
    { href: "/" as const, label: "Home", Icon: Home },
    { href: "/training?section=workouts" as const, label: "Workouts", Icon: Dumbbell },
    { href: "/training?section=calendar" as const, label: "Calendar", Icon: CalendarDays },
    { href: "/training?section=workout-history" as const, label: "History", Icon: History },
    { href: "/settings" as const, label: "Settings", Icon: Settings },
  ];
  const isLoginRoute = pathname === "/login";

  return (
    <AuthProvider>
      <div className="min-h-screen">
        {!isLoginRoute && (
          <header className="site-header">
            <TopNav />
          </header>
        )}
        <main className={isLoginRoute ? "flex min-h-screen w-full items-center justify-center" : "w-full"}>
          {isLoginRoute ? (
            children
          ) : (
            <div className="page-content w-full px-4 pb-8 pt-[96px] sm:px-6 min-[1281px]:px-24 min-[1281px]:pt-[144px]">
              {children}
            </div>
          )}
        </main>
        {!isLoginRoute && <nav className="responsive-bottom-nav hidden" aria-label="Quick navigation">
          {navigation.map(({ href, label, Icon }) => <Link key={href} href={href} onClick={(event) => {
            if (pathname === "/training" && href.startsWith("/training?")) {
              event.preventDefault();
              window.history.replaceState(null, "", href);
              window.dispatchEvent(new CustomEvent("form:section-sync"));
            }
          }} className="responsive-bottom-link"><Icon size={20} aria-hidden="true" /><span>{label}</span></Link>)}
        </nav>}
      </div>
    </AuthProvider>
  );
}
