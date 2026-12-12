"use client";

import { useEffect, useState } from "react";
import { DoorClosed, Download, Trash2 } from "lucide-react";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { deleteOwnAccount } from "@/features/account/repository";
import { SectionPageLayout } from "@/components/section-page-layout";
import { GrowBar } from "@/components/grow-bar";
import { ThemeSettings } from "@/components/theme-settings";
import { deleteAllBackupData, downloadBackup } from "@/features/backup/export-restore";
import { useAuth } from "@/components/auth-provider";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { NoProgram } from "@/components/no-program";
import { formatCatalogLabel } from "@/features/workouts/data/muscles";
import { listWorkouts } from "@/features/workouts/repository";
import { aboveNav, toast } from "@/lib/toast";

const settingsSections = [
  ["program", "Program"],
  ["account", "Account"],
  ["appearance", "Appearance"],
  ["backup", "Backup & restore"],
] as const;

const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function Settings() {
  const { user, configured, signOut } = useAuth();
  const [signOutStep, setSignOutStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [deleteStep, setDeleteStep] = useState<"idle" | "confirm" | "busy">("idle");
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
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const weekDates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  // Local dates with a finished session, so this week's past days can show Done.
  const [loggedDays, setLoggedDays] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    listWorkouts()
      .then((workouts) => setLoggedDays(new Set(workouts.filter((workout) => workout.status === "completed").map((workout) => format(new Date(workout.startedAt), "yyyy-MM-dd")))))
      .catch(() => setLoggedDays(new Set()));
  }, []);
  const [active, setActive] = useState("program");
  const [busy, setBusy] = useState<"json" | "csv" | "delete" | null>(null);
  // Larger screens pick and confirm in the card; phones do both in the nav.
  const [deleteChoice, setDeleteChoice] = useState<null | "choose" | "workouts" | "measurements">(null);
  const [exportChoiceOpen, setExportChoiceOpen] = useState(false);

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

  async function handleDeleteAll(kind: "workouts" | "measurements") {
    setBusy("delete");
    try {
      const count = await deleteAllBackupData(kind);
      setDeleteChoice(null);
      toast.success(kind === "workouts" ? "Workouts deleted" : "Body data deleted", `${count} ${kind} removed.`, aboveNav);
      window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: true } }));
    } catch {
      toast.error("Delete failed", "Could not delete your records. Try again.");
      window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success: false } }));
    } finally {
      setBusy(null);
    }
  }

  const navResult = (success: boolean) =>
    window.dispatchEvent(new CustomEvent("form:workout-delete-result", { detail: { success } }));

  async function handleSignOut() {
    try {
      await signOut();
      navResult(true);
    } catch {
      toast.error("Sign out failed", "Please try again.");
      setSignOutStep("idle");
      navResult(false);
    }
  }

  async function handleDeleteAccount() {
    try {
      await deleteOwnAccount();
    } catch {
      toast.error("Delete failed", "Your account was not deleted. Try again.");
      setDeleteStep("idle");
      navResult(false);
      return;
    }
    navResult(true);
    // The account is gone server-side; clearing the local session may still report an error.
    try { await signOut(); } catch { /* already signed out */ }
  }

  // On mobile the nav morphs into the confirm prompt, like other deletes.
  function confirmAction(id: "__sign_out__" | "__delete_account__", fallback: () => void) {
    if (!window.matchMedia("(width < 640px)").matches) return fallback();
    window.dispatchEvent(new CustomEvent("form:open-history-delete", {
      detail: id === "__sign_out__"
        ? { id, message: "Sign out of this device?", note: "You can sign back in anytime.", confirmLabel: "Sign out", busyLabel: "Signing out…" }
        : { id, message: "Delete your account?", note: "All workouts and measurements are deleted. This cannot be undone.", confirmLabel: "Delete account", busyLabel: "Deleting…" },
    }));
  }

  useEffect(() => {
    const onConfirm = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (id === "__delete_workouts__") void handleDeleteAll("workouts");
      if (id === "__delete_measurements__") void handleDeleteAll("measurements");
      if (id === "__sign_out__") void handleSignOut();
      if (id === "__delete_account__") void handleDeleteAccount();
    };
    window.addEventListener("form:confirm-history-delete", onConfirm);
    return () => window.removeEventListener("form:confirm-history-delete", onConfirm);
  }, []);

  useEffect(() => {
    const onExport = (event: Event) => {
      const format = (event as CustomEvent<string>).detail;
      if (format === "json" || format === "csv") void handleExport(format);
    };
    window.addEventListener("form:export", onExport);
    return () => window.removeEventListener("form:export", onExport);
  }, []);

  function selectSection(id: string) {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
  }

  async function handleExport(format: "json" | "csv") {
    setBusy(format);
    try {
      await downloadBackup(format);
      toast.success("Backup exported", `Downloaded form-export.${format}.`, aboveNav);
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
          {!planLoading && !activeProgram ? <NoProgram /> : <div className="max-w-xl sm:mt-8">
            <div className="px-3 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{activeProgram?.name ?? "—"}</p>
                  <p className="mb-6 mt-1 text-xs text-muted">
                    {planLoading || activeVersion == null ? "Loading…" : `Version ${activeVersion} · ${blockRange}`}
                  </p>
                </div>
              </div>
              <span className="block h-1.5 overflow-hidden rounded-full bg-purple/15">
                <GrowBar className="block h-full rounded-full bg-purple" style={{ width: `${blockProgress * 100}%` }} />
              </span>
              <div className="mt-2 flex justify-between text-xs tabular-nums text-muted">
                <span>Week {String(week).padStart(2, "0")} of {totalWeeks}</span>
                <span>{totalWeeks - week} {totalWeeks - week === 1 ? "week" : "weeks"} left</span>
              </div>
            </div>
          {activeProgram && (
            <>
              <ol className="mt-6 space-y-3">
                {weekDates.map((date) => {
                  // Each date follows the plan active on it, so browsing across a plan change stays correct.
                  const day = Object.values(current(date)?.days ?? {}).find((entry) => entry.weekdays.includes(date.getDay()) && !entry.isRestDay);
                  const sets = day?.exercises.reduce((total, exercise) => total + exercise.sets, 0) ?? 0;
                  const parts = [...new Set(day?.exercises.map((exercise) => exercise.catalog?.body_part).filter(Boolean) as string[])];
                  const focus = parts.slice(0, 3).map(formatCatalogLabel).join(" · ") + (parts.length > 3 ? ` +${parts.length - 3} more` : "");
                  const isToday = isSameDay(date, new Date());
                  const done = loggedDays.has(format(date, "yyyy-MM-dd"));
                  return (
                    <li key={date.toISOString()} aria-current={isToday ? "date" : undefined} className="flex items-center">
                        <div className={`flat-card frost-card min-w-0 flex-1 rounded-2xl border border-transparent px-4 py-3 ${isToday && !done ? "program-today-card" : ""}`}>
                          <p className={`flex items-center gap-1.5 text-xs ${isToday && !done ? "text-purple" : "text-muted"}`}>{format(date, "EEE d")}</p>
                          <p className="mt-0.5 truncate text-sm font-medium text-ink">{day?.label ?? "Rest"}</p>
                          {day && <><p className="mt-2.5 truncate text-xs text-muted">{focus}</p><p className="mt-[5px] text-xs text-muted">{day.exercises.length} exercises · {sets} sets</p></>}
                        </div>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          </div>}
        </section>
      )}
      {active === "account" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Account</h2>
          {configured && user ? (
            <div className="max-w-xl sm:mt-6">
              <div className="flat-card frost-card flex items-center gap-4 rounded-[1.75rem] px-5 py-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-purple/15 text-[20px] lowercase text-purple" aria-hidden="true">{(user.email ?? "?").charAt(0)}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{user.email}</p>
                  <p className="mt-0.5 text-xs text-muted">Signed in on this device</p>
                </div>
              </div>
              <h3 className="mb-3 mt-8 px-5 text-xs font-medium text-ink">Account details</h3>
              <ul className="flat-card frost-card overflow-hidden rounded-[1.5rem] py-1.5">
                {([
                  ["Member since", user.created_at ? longDate(user.created_at) : "—"],
                  ["Last sign-in", user.last_sign_in_at ? longDate(user.last_sign_in_at) : "—"],
                  ["Sign-in method", "Email & password"],
                ] as const).map(([label, value]) => (
                  <li key={label} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <span className="shrink-0 text-xs text-muted">{label}</span>
                    <span className="min-w-0 truncate text-xs text-ink">{value}</span>
                  </li>
                ))}
              </ul>
              <h3 className="mb-3 mt-8 px-5 text-xs font-medium text-ink">Actions</h3>
              <ul className="flat-card frost-card overflow-hidden rounded-[1.5rem] py-1.5">
                <li className="px-5 py-3.5">
                {signOutStep === "idle" ? (
                  <button type="button" onClick={() => confirmAction("__sign_out__", () => setSignOutStep("confirm"))} className="flex w-full items-center gap-2 text-left">
                    <DoorClosed className="h-4 w-4 shrink-0 text-negative" strokeWidth={1.8} aria-hidden="true" />
                    <span className="shrink-0 text-xs text-negative">Sign out</span>
                    <span className="ml-auto min-w-0 truncate text-xs text-muted">On this device</span>
                  </button>
                ) : (
                  <div>
                    <p className="text-xs text-ink">Sign out of this device?</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={signOutStep === "busy"} onClick={() => setSignOutStep("idle")} className="h-10 flex-1 rounded-xl bg-muted/10 text-xs font-medium text-ink disabled:opacity-60">Cancel</button>
                      <button
                        type="button"
                        disabled={signOutStep === "busy"}
                        onClick={() => { setSignOutStep("busy"); void handleSignOut(); }}
                        className="h-10 flex-1 rounded-xl bg-negative text-xs font-medium text-white disabled:opacity-60"
                      >
                        {signOutStep === "busy" ? "Signing out…" : "Sign out"}
                      </button>
                    </div>
                  </div>
                )}
                </li>
                <li className="px-5 py-3.5">
                {deleteStep === "idle" ? (
                  <button type="button" onClick={() => confirmAction("__delete_account__", () => setDeleteStep("confirm"))} className="flex w-full items-center gap-2 text-left">
                    <Trash2 className="h-4 w-4 shrink-0 text-negative" strokeWidth={1.8} aria-hidden="true" />
                    <span className="shrink-0 text-xs text-negative">Delete account</span>
                  </button>
                ) : (
                  <div>
                    <p className="text-xs text-ink">Delete your account?</p>
                    <p className="mt-1 text-xs leading-5 text-muted">All workouts and measurements are deleted for good. This cannot be undone — export a backup first if you want to keep them.</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={deleteStep === "busy"} onClick={() => setDeleteStep("idle")} className="h-10 flex-1 rounded-xl bg-muted/10 text-xs font-medium text-ink disabled:opacity-60">Cancel</button>
                      <button
                        type="button"
                        disabled={deleteStep === "busy"}
                        onClick={() => { setDeleteStep("busy"); void handleDeleteAccount(); }}
                        className="h-10 flex-1 rounded-xl bg-negative text-xs font-medium text-white disabled:opacity-60"
                      >
                        {deleteStep === "busy" ? "Deleting…" : "Delete account"}
                      </button>
                    </div>
                  </div>
                )}
                </li>
              </ul>
            </div>
          ) : (
            <p className="text-xs text-muted sm:mt-6">Not signed in.</p>
          )}
        </section>
      )}
      {active === "appearance" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Appearance</h2>
          <p className="sm:mt-2 text-sm text-muted">
            Mode and font for the whole workspace. Cyan is the fixed highlight accent.
          </p>
          <div className="mt-7">
            <ThemeSettings />
          </div>
        </section>
      )}
      {active === "backup" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Backup &amp; restore</h2>
          <p className="max-w-xl text-xs leading-5 text-muted sm:mt-3">
            Export your workouts and measurements as JSON or CSV, or clear all logged data.
          </p>
          <div className="max-w-xl">
            <ul className="flat-card frost-card mt-8 overflow-hidden rounded-[1.5rem] py-1.5">
              <li>
                <button
                  type="button"
                  data-no-press
                  disabled={busy !== null}
                  aria-expanded={exportChoiceOpen}
                  onClick={() => {
                    // On mobile the nav morphs into the JSON/CSV choice; on larger screens the choice opens here.
                    if (window.matchMedia("(width < 640px)").matches) {
                      window.dispatchEvent(new CustomEvent("form:open-export"));
                      return;
                    }
                    setExportChoiceOpen((open) => !open);
                  }}
                  className="flex w-full items-center gap-2 px-5 py-3.5 text-left disabled:opacity-60"
                >
                  <Download className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.8} aria-hidden="true" />
                  <span className="shrink-0 text-xs text-ink">{busy === "json" || busy === "csv" ? "Exporting…" : "Export data"}</span>
                  <span className="ml-auto min-w-0 truncate text-xs text-muted">JSON or CSV</span>
                </button>
                {exportChoiceOpen && (
                  <div className="flex gap-2 px-5 pb-3.5">
                    {([["csv", "CSV"], ["json", "JSON"]] as const).map(([key, label]) => (
                      <button key={key} type="button" disabled={busy !== null} onClick={() => { setExportChoiceOpen(false); void handleExport(key); }} className="h-10 flex-1 rounded-xl bg-muted/10 text-xs font-medium text-ink disabled:opacity-60">
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </li>
              <li className="px-5 py-3.5">
                {deleteChoice === null ? (
                  <button
                    type="button"
                    data-no-press
                    disabled={busy !== null}
                    onClick={() => {
                      // On mobile the nav morphs into the confirm prompt, like other deletes.
                      if (window.matchMedia("(width < 640px)").matches) {
                        window.dispatchEvent(new CustomEvent("form:open-delete-choice"));
                        return;
                      }
                      setDeleteChoice("choose");
                    }}
                    className="flex w-full items-center gap-2 text-left disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4 shrink-0 text-negative" strokeWidth={1.8} aria-hidden="true" />
                    <span className="shrink-0 text-xs text-negative">Delete data</span>
                    <span className="ml-auto min-w-0 truncate text-xs text-muted">Workouts or body data</span>
                  </button>
                ) : (
                  <div>
                    <p className="text-xs text-ink">{deleteChoice === "choose" ? "Delete data" : deleteChoice === "workouts" ? "Delete all workouts?" : "Delete all body data?"}</p>
                    <p className="mt-1 text-xs leading-5 text-muted">{deleteChoice === "choose" ? "Choose what to delete." : "This cannot be undone."}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busy !== null} onClick={() => setDeleteChoice(null)} className="h-10 flex-1 rounded-xl bg-muted/10 text-xs font-medium text-ink disabled:opacity-60">Cancel</button>
                      {deleteChoice === "choose" ? ([["workouts", "Workouts"], ["measurements", "Body data"]] as const).map(([kind, label]) => (
                        <button key={kind} type="button" onClick={() => setDeleteChoice(kind)} className="h-10 flex-1 rounded-xl bg-muted/10 text-xs font-medium text-negative">{label}</button>
                      )) : (
                        <button type="button" disabled={busy !== null} onClick={() => void handleDeleteAll(deleteChoice)} className="h-10 flex-1 rounded-xl bg-negative text-xs font-medium text-white disabled:opacity-60">
                          {busy === "delete" ? "Deleting…" : "Delete"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            </ul>
          </div>
        </section>
      )}
    </SectionPageLayout>
  );
}
