"use client";

import { useEffect, useState } from "react";
import { DoorClosed, Plus, Trash2 } from "lucide-react";
import { Accordion } from "@/components/accordion";
import { motion, useReducedMotion } from "framer-motion";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { deleteOwnAccount } from "@/features/account/repository";
import { SectionPageLayout } from "@/components/section-page-layout";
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
  const [active, setActive] = useState("program");
  const [busy, setBusy] = useState<"json" | "csv" | "delete" | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const reduceMotion = useReducedMotion();
  const [exportOpen, setExportOpen] = useState<"json" | "csv" | "delete" | null>(null);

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
      if (id === "__delete_all_data__") void handleDeleteAll();
      if (id === "__sign_out__") void handleSignOut();
      if (id === "__delete_account__") void handleDeleteAccount();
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

  const backupRow = (key: "json" | "csv" | "delete", label: string, meta: string, body: React.ReactNode, danger = false) => {
    const isOpen = exportOpen === key;
    return (
      // Inset 6px so the open row's fill has rounded edges; 6px + 14px keeps text on the 20px line.
      <li key={key} className={`backup-accordion-item mx-1.5 rounded-2xl transition-[background-color] duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isOpen ? "is-expanded bg-line/25" : ""}`}>
        <Accordion
          open={isOpen}
          onToggle={() => setExportOpen(isOpen ? null : key)}
          // Closed: name | subtext | +. Open: subtext drops under the name.
          triggerClassName={`grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-2 px-3.5 py-3.5 text-left`}
          header={<>
            <span className={`col-start-1 row-start-1 text-xs ${danger ? "text-negative" : "text-ink"}`}>{label}</span>
            {/* Fit-content box (justify-self) so the layout animation moves the text, not an empty track. */}
            <motion.span
              layout="position"
              // Same keyframes under both labels: each toggle replays the blur-to-clear while it moves.
              variants={{ open: { filter: ["blur(4px)", "blur(0px)"], opacity: [0.5, 1] }, closed: { filter: ["blur(4px)", "blur(0px)"], opacity: [0.5, 1] } }}
              initial={false}
              animate={isOpen ? "open" : "closed"}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.65, ease: [0.16, 1, 0.3, 1] }} className={`min-w-0 max-w-full truncate text-xs text-muted ${isOpen ? "col-span-2 col-start-1 row-start-2 mt-0.5 justify-self-start" : "col-start-2 row-start-1 justify-self-end"}`}>{meta}</motion.span>
            <Plus className={`col-start-3 row-start-1 h-4 w-4 shrink-0 text-ink transition-transform duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${isOpen ? "rotate-45" : ""}`} strokeWidth={1.8} aria-hidden="true" />
          </>}
        >
          <div className="px-3.5 pb-3.5">{body}</div>
        </Accordion>
      </li>
    );
  };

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
          <div className="program-block-card flat-card frost-card mt-4 max-w-xl rounded-[1.75rem] px-5 py-4 sm:mt-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm text-ink">{activeProgram?.name ?? "—"}</p>
                <p className="mb-6 mt-1 text-xs text-muted">
                  {planLoading || activeVersion == null ? "Loading…" : `Version ${activeVersion} · ${blockRange}`}
                </p>
              </div>
            </div>
            <span className="block h-1.5 overflow-hidden rounded-full bg-purple/15">
              <span className="bar-grow block h-full rounded-full bg-purple" style={{ width: `${blockProgress * 100}%` }} />
            </span>
            <div className="mt-2 flex justify-between text-xs tabular-nums text-muted">
              <span>Week {String(week).padStart(2, "0")} of {totalWeeks}</span>
              <span>{totalWeeks - week} {totalWeeks - week === 1 ? "week" : "weeks"} left</span>
            </div>
          </div>
          {activeProgram && (
            <div className="max-w-xl">
              <h3 className="mb-5 mt-8 pl-[10px] text-xs font-medium text-ink">Weekly schedule</h3>
              <ul className="space-y-2">
                {weekDates.map((date) => {
                  // Each date follows the plan active on it, so browsing across a plan change stays correct.
                  const day = Object.values(current(date)?.days ?? {}).find((entry) => entry.weekdays.includes(date.getDay()) && !entry.isRestDay);
                  const sets = day?.exercises.reduce((total, exercise) => total + exercise.sets, 0) ?? 0;
                  const isToday = isSameDay(date, new Date());
                  return (
                    <li key={date.toISOString()} className="flex items-center gap-3">
                      <span className={`flex w-12 shrink-0 flex-col items-center ${isToday ? "text-positive" : "text-muted"}`}>
                        <span className="text-xs uppercase">{format(date, "EEE")}</span>
                        <span className={`text-xs tabular-nums ${isToday ? "" : "text-ink"}`}>{format(date, "d")}</span>
                      </span>
                      {day ? (
                        <div className={`min-w-0 flex-1 rounded-2xl px-4 py-3 ${isToday ? "bg-positive/15" : "flat-card frost-card"}`}>
                          <p className={`truncate text-xs ${isToday ? "text-positive" : "text-ink"}`}>{day.label}</p>
                          <p className="mt-0.5 text-xs text-muted">{day.exercises.length} exercises · {sets} sets</p>
                        </div>
                      ) : (
                        <p className="min-w-0 flex-1 px-4 py-3 text-xs text-muted">Rest</p>
                      )}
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
            <div className="mt-4 max-w-xl sm:mt-6">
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
            <p className="mt-6 text-xs text-muted">Not signed in.</p>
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
          <p className="max-w-xl px-5 text-xs leading-5 text-muted max-sm:pt-3 sm:mt-3">
            Export JSON or CSV directly from your Supabase records.
          </p>
          <div className="max-w-xl">
            <ul className="mt-3 py-1.5">
              {([
                ["json", "Export JSON", "Full backup", "Download all workouts, measurements, and active program data in a JSON file."],
                ["csv", "Export CSV", "Spreadsheet", "Download workout sets and body measurement records in CSV format for spreadsheets."],
              ] as const).map(([key, label, meta, description]) => backupRow(key, label, meta, <>
                <p className="text-xs leading-5 text-muted">{description}</p>
                <button type="button" disabled={busy !== null} onClick={() => void handleExport(key)} className="history-action-btn mt-3 inline-flex min-h-9 items-center justify-center rounded-full px-4 text-xs font-medium disabled:opacity-60">
                  {busy === key ? "Exporting…" : label}
                </button>
              </>))}
              {backupRow("delete", "Delete data", "Workouts & measurements", <>
                <p className="text-xs leading-5 text-muted">Permanently deletes every logged workout and measurement. This cannot be undone.</p>
                {!confirmDeleteAll ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      // On mobile the nav morphs into the confirm prompt, like other deletes.
                      if (window.matchMedia("(width < 640px)").matches) {
                        window.dispatchEvent(new CustomEvent("form:open-history-delete", { detail: { id: "__delete_all_data__", message: "Delete all data?" } }));
                        return;
                      }
                      setConfirmDeleteAll(true);
                    }}
                    className="history-action-btn history-delete-btn mt-3 inline-flex min-h-9 items-center justify-center rounded-full px-4 text-xs font-medium text-negative disabled:opacity-60"
                  >
                    Delete data
                  </button>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy !== null} onClick={() => setConfirmDeleteAll(false)} className="h-10 flex-1 rounded-xl bg-muted/10 text-xs font-medium text-ink disabled:opacity-60">Cancel</button>
                    <button type="button" disabled={busy !== null} onClick={() => void handleDeleteAll()} className="h-10 flex-1 rounded-xl bg-negative text-xs font-medium text-white disabled:opacity-60">
                      {busy === "delete" ? "Deleting…" : "Delete data"}
                    </button>
                  </div>
                )}
              </>, true)}
            </ul>
          </div>
        </section>
      )}
    </SectionPageLayout>
  );
}
