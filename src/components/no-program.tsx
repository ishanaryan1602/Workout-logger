import Link from "next/link";
import { Dumbbell } from "lucide-react";

// Shown when the signed-in user has no program yet.
export function NoProgram() {
  return <div className="rounded-2xl border border-line p-6 text-center">
    <Dumbbell className="mx-auto mb-3 text-muted" size={24} strokeWidth={1.6}/>
    <p className="text-sm font-medium text-ink">No workout program yet</p>
    <p className="mt-1 text-sm text-muted">Create your own program to start planning and logging workouts.</p>
    <Link href="/program" className="card-btn mt-4 inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-medium">Create program</Link>
  </div>;
}
