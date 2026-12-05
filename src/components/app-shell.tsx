"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/auth-provider";
import { TopNav } from "@/components/top-nav";
import { WorkoutReminder } from "@/components/workout-reminder";
import { WorkoutProgramProvider } from "@/features/workouts/data/program-context";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLoginRoute = pathname === "/login";

  return (
    <AuthProvider>
      <WorkoutProgramProvider>
      {!isLoginRoute && <WorkoutReminder />}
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
      </div>
      </WorkoutProgramProvider>
    </AuthProvider>
  );
}
