"use client";

import Link from "next/link";
import { use } from "react";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { DetailLayout } from "@/components/detail-layout";
import { SessionSequence } from "../session-sequence";
import { WorkoutExerciseDetails } from "./workout-exercise-details";

const purposes: Record<string, string> = {
  "incline-db-press": "Targets the upper chest. Lower the dumbbells under control and let each arm follow its natural path.",
  "recline-biceps-curl": "The incline stretches the biceps at the bottom. Keep your upper arms still as you curl.",
  "wide-grip-lat-pulldown": "Targets the lats and upper back. Drive your elbows down and control the stretch at the top.",
  "lying-triceps-pushdown": "Bench support keeps your torso still so you can focus on extending your elbows and loading the triceps.",
  "smith-incline-press": "The incline targets the upper chest, and the guided bar lets you press with less balance work.",
  "lateral-raise": "Targets the side delts. Lift without swinging and lower the weights under control.",
  "single-arm-lat-pulldown": "Train one lat at a time. Reach fully at the top and draw your elbow toward your side.",
  "barbell-curl": "Builds elbow-flexion strength with an underhand grip. Keep your shoulders still during the curl.",
  "reverse-curl": "An overhand grip shifts more work to the brachialis and forearms as you curl.",
  "db-shoulder-press": "Trains the delts and triceps. Press overhead and lower the dumbbells under control.",
  "db-shrugs": "Targets the upper traps. Lift your shoulders straight up, pause briefly, and lower under control.",
  "cable-wrist-curl": "Targets the forearm flexors. Curl at the wrist and keep your forearm still.",
  "incline-smith-press": "Targets the upper chest. The guided bar provides a stable path for controlled presses.",
  "machine-flat-press": "Targets the chest and triceps. The supported setup lets you focus on controlled pressing.",
  "pec-deck-fly": "Targets the chest. Bring your arms together with elbows slightly bent, then return under control.",
  "overhead-cable-extension": "The overhead position stretches the triceps long head. Keep your upper arms steady while extending your elbows.",
  "single-arm-triceps-pushdown": "Trains each triceps separately. Keep your upper arm still as you extend your elbow.",
  "cable-crunch": "Targets the abs. Curl your rib cage toward your pelvis while keeping your hips still.",
  "wrist-curl": "Targets the forearm flexors. Move through the wrist while keeping your forearm still.",
  "lat-pulldown": "Targets the lats. Let your arms reach overhead, then pull your elbows down toward your sides.",
  "chest-supported-row": "Targets the upper back. Keep your chest on the pad and drive your elbows back.",
  "single-arm-cable-row": "Targets the lats and upper back one side at a time. Let your shoulder blade move naturally.",
  "alternating-db-curl": "Work one arm at a time with a palm-up grip. Keep your shoulder still as you curl.",
  "hammer-curl": "A neutral grip trains the brachialis and forearms. Keep your wrists straight throughout the curl.",
  "wrist-extension": "Targets the forearm extensors. Lift the back of your hand while keeping your forearm supported.",
  "leg-press": "Targets the quads and glutes. Lower under control while keeping your torso against the pad.",
  "leg-extension": "Isolates the quads. Straighten your knees smoothly and lower the pad under control.",
  "leg-curl": "Targets the hamstrings by bending the knee. Keep your hips steady and control the return.",
  "cuffed-cable-lateral-raise": "Targets the side delts. The cuff keeps cable tension on the arm without requiring a grip.",
  "reverse-pec-deck": "Targets the rear delts and upper back. Keep your chest supported as you open your arms.",
  "romanian-deadlift": "Targets the hamstrings and glutes. Hinge at your hips with soft knees and lower under control.",
};

const targets: Record<string, string[]> = {
  "incline-db-press": ["Upper chest", "Front delts", "Triceps"],
  "recline-biceps-curl": ["Biceps"],
  "wide-grip-lat-pulldown": ["Lats", "Upper back", "Biceps"],
  "lying-triceps-pushdown": ["Triceps"],
  "smith-incline-press": ["Chest", "Shoulders", "Triceps"],
  "lateral-raise": ["Shoulders"],
  "single-arm-lat-pulldown": ["Lats", "Biceps"],
  "barbell-curl": ["Biceps"],
  "reverse-curl": ["Biceps", "Forearms"],
  "db-shoulder-press": ["Shoulders", "Triceps"],
  "db-shrugs": ["Upper back", "Shoulders"],
  "cable-wrist-curl": ["Forearms"],
  "incline-smith-press": ["Upper chest", "Front delts", "Triceps"],
  "machine-flat-press": ["Chest", "Front delts", "Triceps"],
  "pec-deck-fly": ["Chest"],
  "overhead-cable-extension": ["Triceps"],
  "single-arm-triceps-pushdown": ["Triceps"],
  "cable-crunch": ["Abs"],
  "wrist-curl": ["Forearms"],
  "lat-pulldown": ["Lats", "Biceps"],
  "chest-supported-row": ["Upper back", "Lats", "Rear delts"],
  "single-arm-cable-row": ["Lats", "Upper back", "Biceps"],
  "alternating-db-curl": ["Biceps"],
  "hammer-curl": ["Brachialis", "Forearms"],
  "wrist-extension": ["Forearms"],
  "leg-press": ["Quads", "Glutes"],
  "leg-extension": ["Quads"],
  "leg-curl": ["Hamstrings"],
  "cuffed-cable-lateral-raise": ["Lateral delts"],
  "reverse-pec-deck": ["Rear delts", "Upper back"],
  "romanian-deadlift": ["Hamstrings", "Glutes", "Lower back"],
};

export default function WorkoutDetails({ params }: { params: Promise<{ dayKey: string }> }) {
  const { dayKey } = use(params);
  const { current, loading } = useWorkoutProgram();
  const day = current(new Date())?.days[dayKey];
  if (loading) return <div data-route-loading="true" className="min-h-[40vh]" aria-label="Loading workout plan" />;
  if (!day) return notFound();

  const totalSets = day.exercises.reduce((total, exercise) => total + exercise.sets, 0);

  return <DetailLayout backHref="/training?section=workouts" backLabel="Training" breadcrumbSection="Workouts" breadcrumbSectionHref="/training?section=workouts" currentLabel={day.label} showMobileTitle description={`${day.exercises.length} exercises · ${totalSets} sets`} scrollable sidebar={<SessionSequence exercises={day.exercises} />}>
    <WorkoutExerciseDetails exercises={day.exercises} purposes={purposes} targets={targets} />
    <Link href={`/workouts/${dayKey}`} className="mobile-workout-log-button sm:hidden">
      <span>Log Session</span><ChevronRight size={20} strokeWidth={2} aria-hidden="true" />
    </Link>
    <div className="workout-action-bar hidden justify-center sm:flex min-[1281px]:justify-end">
      <Link href={`/workouts/${dayKey}`} className="card-btn hidden h-10 items-center justify-center rounded-xl px-5 text-sm font-medium sm:inline-flex">
        Log this workout
      </Link>
    </div>
  </DetailLayout>;
}
