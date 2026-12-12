import Link from "next/link";
import { Dumbbell } from "lucide-react";

// Shown when the signed-in user has no program yet.
// `compact` fits it inside a dashboard section; otherwise it fills the screen.
export function NoProgram({ compact = false }: { compact?: boolean }) {
  return <div className={`flex flex-col items-center justify-center text-center ${compact ? "p-2" : "min-h-[calc(100dvh-16rem)] p-6"}`}>
      {!compact && <Dumbbell className="mx-auto mb-3 text-muted" size={24} strokeWidth={1.6}/>}
      <p className="text-sm font-medium text-ink">No workout program yet</p>
      <p className="mt-1 text-sm text-muted">Create your own program to start planning and logging workouts.</p>
      <Link href="/program" className="card-btn mt-4 inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-medium">Create program</Link>
  </div>;
}
