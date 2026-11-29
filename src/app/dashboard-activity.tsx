"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listMeasurements } from "@/features/measurements/repository";
import { listWorkouts } from "@/features/workouts/repository";

type Activity = { id: string; date: string; title: string; detail: string; href: string };

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function DashboardActivity() {
  const [items, setItems] = useState<Activity[]>([]);

  useEffect(() => {
    Promise.all([listWorkouts(), listMeasurements()])
      .then(([workouts, measurements]) => {
        const activity: Activity[] = [
          ...workouts.slice(0, 3).map((item) => ({
            id: `workout-${item.id}`,
            date: item.startedAt,
            title: item.dayKey.replace("-", " "),
            detail: `${item.exercises.length} exercises`,
            href: "/training?section=workout-history",
          })),
          ...measurements.slice(0, 3).map((item) => ({
            id: `measurement-${item.id}`,
            date: item.measuredAt,
            title: "Measurement check-in",
            detail:
              [
                item.bodyWeightKg && `${item.bodyWeightKg} kg`,
                item.waistCm && `${item.waistCm} cm waist`,
                item.chestCm && `${item.chestCm} cm chest`,
              ]
                .filter(Boolean)
                .join(" · ") || "Measurements logged",
            href: "/training?section=measurement-history",
          })),
        ];
        setItems(
          activity
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 4)
        );
      })
      .catch(() => setItems([]));
  }, []);

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Recent activity</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight">Stay in rhythm.</h2>
        </div>
        <Link
          href="/training?section=measurement-history"
          className="text-sm font-medium text-purple transition hover:text-ink"
        >
          View all →
        </Link>
      </div>
      <div className="mt-6">
        {items.length ? (
          items.map((item) => (
            <a
              href={item.href}
              key={item.id}
              className="flex items-center justify-between gap-4 py-4 transition first:pt-0 last:pb-0 hover:text-purple"
            >
              <div>
                <p className="font-medium capitalize">{item.title}</p>
                <p className="mt-1 text-sm text-muted">{item.detail}</p>
              </div>
              <time className="shrink-0 text-xs text-muted">{formatDate(item.date)}</time>
            </a>
          ))
        ) : (
          <p className="py-3 text-sm text-muted">
            Your recent workouts and measurements will appear here.
          </p>
        )}
      </div>
    </div>
  );
}
