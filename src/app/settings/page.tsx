"use client";

import { useEffect, useState } from "react";
import { DoorClosed, Plus } from "lucide-react";
import { Accordion } from "@/components/accordion";
import { SectionPageLayout } from "@/components/section-page-layout";
import Link from "next/link";
import { ThemeSettings } from "@/components/theme-settings";
import { deleteAllBackupData, downloadBackup } from "@/features/backup/export-restore";
import { useAuth } from "@/components/auth-provider";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { toast } from "@/lib/toast";

const settingsSections = [
  ["program", "Program"],
  ["account", "Account"],
  ["appearance", "Appearance"],
  ["backup", "Backup & restore"],
] as const;

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function Settings() {
  const { user, configured, signOut } = useAuth();
  const [signOutStep, setSignOutStep] = useState<"idle" | "confirm" | "busy">("idle");
  const { current, loading: planLoading } = useWorkoutProgram();
  const activeProgram = current(new Date());
  const activeVersion = activeProgram?.version;
  const [startYear, startMonth, startDay] = (activeProgram?.effectiveFrom ?? "").split("-").map(Number);
  const totalWeeks = activeProgram?.durationWeeks ?? 16;
  const daysIn = activeProgram ? Math.max(0, Math.floor((Date.now() - new Date(startYear, startMonth - 1, startDay).getTime()) / 86_400_000)) : 0;
  const week = Math.min(totalWeeks, Math.floor(daysIn / 7) + 1);
  const blockProgress = Math.min(1, daysIn / (totalWeeks * 7));
  const shortDate = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const blockEnd = new Date(startYear, startMonth - 1, startDay + totalWeeks * 7 - 1);
  const blockRange = activeProgram ? `${shortDate(new Date(startYear, startMonth - 1, startDay))} – ${shortDate(blockEnd)}` : "";
  const todayWeekday = new Date().getDay();
  const [active, setActive] = useState("program");
  const [busy, setBusy] = useState<"json" | "csv" | "delete" | null>(null);
  const [backupExpanded, setBackupExpanded] = useState<"json" | "csv" | "delete" | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  useEffect(() => {
    const syncSection = () => {
      const hash = window.location.hash.slice(1);
      setActive(settingsSections.some(([id]) => id === hash) ? hash : settingsSections[0][0]);
    };
    syncSection();
    window.addEventListener("hashchange", syncSection);
    window.addEventListener("popstate", syncSection);
    window.addEventListener("form:section-sync", syncSection);
    return () => {
      window.removeEventListener("hashchange", syncSection);
      window.removeEventListener("popstate", syncSection);
      window.removeEventListener("form:section-sync", syncSection);
    };
  }, []);

  async function handleDeleteAll() {
    setBusy("delete");
    try {
      const deleted = await deleteAllBackupData();
      setConfirmDeleteAll(false);
      toast.success(
        "All data deleted",
        `${deleted.workouts} workouts and ${deleted.measurements} measurements removed.`
      );
      window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: true } }));
    } catch {
      toast.error("Delete failed", "Could not delete your records. Try again.");
      window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: false } }));
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    const onConfirm = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== "__delete_all_data__") return;
      void handleDeleteAll();
    };
    window.addEventListener("form:confirm-history-delete", onConfirm);
    return () => window.removeEventListener("form:confirm-history-delete", onConfirm);
  }, []);

  function selectSection(id: string) {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
  }

  async function handleExport(format: "json" | "csv") {
    setBusy(format);
    try {
      await downloadBackup(format);
      toast.success("Backup exported", `Downloaded form-export.${format}.`);
    } catch {
      toast.error("Export failed", "Could not export records from Supabase.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <SectionPageLayout
      eyebrow="Settings"
      title="Settings"
      description="Account session, workspace theme, and backup tools."
      items={settingsSections}
      activeId={active}
      onSelect={selectSection}
      sidebarAriaLabel="Settings sections"
      contentClassName="settings-content min-h-64"
    >
      {active === "program" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Program</h2>
          <p className="hidden max-w-lg text-sm leading-6 text-muted sm:mt-2 sm:block">
            Your active training plan and its current block. Workout templates remain versioned so
            past sessions keep their original structure.
          </p>
          <div className="program-block-card flat-card frost-card mt-4 max-w-xl rounded-[1.5rem] p-5 sm:mt-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xl font-medium tracking-tight text-ink">{activeProgram?.name ?? "—"}</p>
                <p className="mt-1 text-xs text-muted">
                  {planLoading || activeVersion == null ? "Loading…" : `Version ${activeVersion} · ${blockRange}`}
                </p>
              </div>
            </div>
            <span className="mt-5 block h-1.5 overflow-hidden rounded-full bg-purple/15">
              <span className="bar-grow block h-full rounded-full bg-purple" style={{ width: `${blockProgress * 100}%` }} />
            </span>
            <div className="mt-2 flex justify-between text-xs tabular-nums text-muted">
              <span>Week {String(week).padStart(2, "0")} of {totalWeeks}</span>
              <span>{totalWeeks - week} {totalWeeks - week === 1 ? "week" : "weeks"} left</span>
            </div>
          </div>
          {activeProgram && (
            <div className="mt-7 max-w-xl">
              <p className="mb-2 px-1 text-xs font-medium text-muted">Weekly schedule</p>
              <ul className="space-y-1.5">
                {WEEK_ORDER.map((weekday) => {
                  const day = Object.values(activeProgram.days).find((entry) => entry.weekdays.includes(weekday) && !entry.isRestDay);
                  const isToday = weekday === todayWeekday;
                  const rowClass = "flat-card frost-card flex items-center gap-3 rounded-2xl px-4 py-3";
                  const sets = day?.exercises.reduce((total, exercise) => total + exercise.sets, 0) ?? 0;
                  const content = (
                    <>
                      <span className={`w-9 text-xs font-medium ${isToday ? "text-positive" : "text-muted"}`}>{WEEKDAY_NAMES[weekday]}</span>
                      <span className={`min-w-0 flex-1 truncate text-sm ${day ? "font-medium text-ink" : "text-muted"}`}>{day?.label ?? "Rest"}</span>
                      {day && <span className="shrink-0 text-xs tabular-nums text-muted">{day.exercises.length} exercises · {sets} sets</span>}
                    </>
                  );
                  return (
                    <li key={weekday}>
                      {day ? <Link href={`/workouts/${day.dayKey}/details`} className={rowClass}>{content}</Link> : <div className={rowClass}>{content}</div>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}
      {active === "account" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Account</h2>
          {configured && user ? (
            <div className="mt-4 max-w-xl space-y-3 sm:mt-6">
              <div className="flat-card frost-card flex items-center gap-4 rounded-[1.5rem] p-5">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-purple/15 text-xl uppercase text-purple" aria-hidden="true">{(user.email ?? "?").charAt(0)}</span>
                <div className="min-w-0">
                  <p className="truncate text-base text-ink">{user.email}</p>
                  <p className="mt-0.5 text-xs text-muted">Signed in on this device</p>
                </div>
              </div>
              <ul className="flat-card frost-card divide-y divide-muted/15 overflow-hidden rounded-2xl">
                {([
                  ["Member since", user.created_at ? longDate(user.created_at) : "—"],
                  ["Last sign-in", user.last_sign_in_at ? longDate(user.last_sign_in_at) : "—"],
                  ["Sign-in method", "Email & password"],
                ] as const).map(([label, value]) => (
                  <li key={label} className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <span className="shrink-0 text-xs text-muted">{label}</span>
                    <span className="min-w-0 truncate text-sm text-ink">{value}</span>
                  </li>
                ))}
              </ul>
              <div className="flat-card frost-card rounded-2xl p-4">
                {signOutStep === "idle" ? (
                  <button type="button" onClick={() => setSignOutStep("confirm")} className="flex w-full items-center gap-3 text-left">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-negative/10 text-negative"><DoorClosed className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="min-w-0">
                      <span className="block text-sm text-negative">Sign out</span>
                      <span className="block text-xs text-muted">End your session on this device</span>
                    </span>
                  </button>
                ) : (
                  <div>
                    <p className="text-sm text-ink">Sign out of this device?</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={signOutStep === "busy"} onClick={() => setSignOutStep("idle")} className="h-10 flex-1 rounded-xl bg-muted/10 text-sm font-medium text-ink disabled:opacity-60">Cancel</button>
                      <button
                        type="button"
                        disabled={signOutStep === "busy"}
                        onClick={async () => {
                          setSignOutStep("busy");
                          try { await signOut(); } catch { toast.error("Sign out failed", "Please try again."); setSignOutStep("idle"); }
                        }}
                        className="h-10 flex-1 rounded-xl bg-negative text-sm font-medium text-white disabled:opacity-60"
                      >
                        {signOutStep === "busy" ? "Signing out…" : "Sign out"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted">Not signed in.</p>
          )}
        </section>
      )}
      {active === "appearance" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Appearance</h2>
          <p className="max-sm:pt-3 sm:mt-2 text-sm text-muted">
            Mode and font for the whole workspace. Emerald is the fixed highlight accent.
          </p>
          <div className="mt-7">
            <ThemeSettings />
          </div>
        </section>
      )}
      {active === "backup" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Backup &amp; restore</h2>
          <p className="sm:mt-3 max-w-lg text-sm leading-6 text-muted">
            Export JSON or CSV directly from your Supabase records.
          </p>
          <div className="mt-6 max-w-xl space-y-1.5">
            {(
              [
                {
                  key: "json",
                  title: "Export JSON",
                  meta: "Full backup",
                  description: "Download all workouts, measurements, and active program data in a JSON file.",
                  actionLabel: busy === "json" ? "Exporting…" : "Export JSON",
                  destructive: false,
                  onAction: () => void handleExport("json"),
                },
                {
                  key: "csv",
                  title: "Export CSV",
                  meta: "Spreadsheet",
                  description: "Download workout sets and body measurement records in CSV format for spreadsheets.",
                  actionLabel: busy === "csv" ? "Exporting…" : "Export CSV",
                  destructive: false,
                  onAction: () => void handleExport("csv"),
                },
                {
                  key: "delete",
                  title: "Delete data",
                  meta: "Clear records",
                  description: "Permanently delete all logged workout sessions and body measurement records.",
                  actionLabel: busy === "delete" ? "Deleting…" : "Delete data",
                  destructive: true,
                  onAction: () => {
                    if (window.matchMedia("(width < 640px)").matches) {
                      window.dispatchEvent(
                        new CustomEvent("form:open-history-delete", {
                          detail: { id: "__delete_all_data__", message: "Delete all data?" },
                        })
                      );
                      return;
                    }
                    setConfirmDeleteAll(true);
                  },
                },
              ] as const
            ).map((item) => {
              const isExpanded = backupExpanded === item.key;
              return (
                <div
                  key={item.key}
                  className={`backup-accordion-item rounded-2xl transition-[background-color] duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                    isExpanded
                      ? "is-expanded bg-line/25"
                      : "bg-transparent"
                  }`}
                >
                  <Accordion
                    open={isExpanded}
                    onToggle={() => {
                      setBackupExpanded(isExpanded ? null : item.key);
                      if (item.key !== "delete") setConfirmDeleteAll(false);
                    }}
                    triggerClassName="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-ink"
                    header={
                      <>
                        <span className="flex min-w-0 flex-1 items-baseline gap-x-2">
                          <span className="shrink-0 text-[14px] font-medium text-ink">{item.title}</span>
                        </span>
                        <Plus
                          size={18}
                          strokeWidth={1.8}
                          aria-hidden="true"
                          className={`shrink-0 text-ink transition-transform duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                            isExpanded ? "rotate-45" : ""
                          }`}
                        />
                      </>
                    }
                  >
                    <div className="px-3.5">
                      <div className="pb-3.5">
                        <p
                          className={`text-xs leading-5 text-muted transition-all duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                            isExpanded ? "translate-y-0 opacity-100 delay-[70ms]" : "-translate-y-1.5 opacity-0"
                          }`}
                        >
                          {item.description}
                        </p>
                        <div
                          className={`mt-3 flex gap-2 transition-all duration-[600ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                            isExpanded ? "translate-y-0 opacity-100 delay-[120ms]" : "-translate-y-1 opacity-0"
                          }`}
                        >
                          {item.key === "delete" && confirmDeleteAll ? (
                            <>
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => setConfirmDeleteAll(false)}
                                className="history-action-btn inline-flex min-h-9 items-center justify-center rounded-full bg-muted/18 px-4 text-xs font-medium text-ink disabled:opacity-60"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void handleDeleteAll()}
                                className="history-delete-btn inline-flex min-h-9 items-center justify-center rounded-full bg-purple/24 px-4 text-xs font-medium text-negative disabled:opacity-60"
                              >
                                {busy === "delete" ? "Deleting…" : "Confirm delete"}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={item.onAction}
                              className={`${
                                item.destructive
                                  ? "history-delete-btn bg-purple/24 text-negative"
                                  : "history-action-btn bg-muted/18 text-ink"
                              } inline-flex min-h-9 items-center justify-center rounded-full px-4 text-xs font-medium disabled:opacity-60`}
                            >
                              {item.actionLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Accordion>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </SectionPageLayout>
  );
}
