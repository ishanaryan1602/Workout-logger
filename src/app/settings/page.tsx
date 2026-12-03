"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { SectionPageLayout } from "@/components/section-page-layout";
import { SyncStatus } from "@/components/sync-status";
import { ThemeSettings } from "@/components/theme-settings";
import { deleteAllBackupData, downloadBackup, restoreBackupJson } from "@/features/backup/export-restore";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { toast } from "@/lib/toast";

const settingsSections = [
  ["program", "Program"],
  ["appearance", "Appearance"],
  ["backup", "Backup & restore"],
] as const;

export default function Settings() {
  const { user, configured } = useAuth();
  const [active, setActive] = useState("program");
  const [busy, setBusy] = useState<"json" | "csv" | "restore" | "delete" | null>(null);
  const [backupExpanded, setBackupExpanded] = useState<"json" | "csv" | "restore" | "delete">("json");
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { current, loading: planLoading } = useWorkoutProgram();
  const activeVersion = current(new Date())?.version;

  useEffect(() => {
    const syncSection = () => {
      const hash = window.location.hash.slice(1);
      if (settingsSections.some(([id]) => id === hash)) setActive(hash);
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

  async function handleRestoreFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy("restore");
    try {
      const text = await file.text();
      const result = await restoreBackupJson(text);
      toast.success(
        "Backup restored",
        `Imported ${result.workouts} workouts and ${result.measurements} measurements.`
      );
    } catch {
      toast.error("Restore failed", "Invalid backup JSON or missing Supabase session.");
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
          <p className="sm:mt-2 max-w-lg text-sm leading-6 text-muted">
            Your active training plan and its current block. Workout templates remain versioned so
            past sessions keep their original structure.
          </p>
          <div className="mt-8 grid max-w-xl grid-cols-[repeat(3,auto)] justify-start gap-x-9 sm:grid-cols-3 sm:justify-normal sm:gap-6 sm:py-6">
            <div>
              <p className="text-[8px] uppercase tracking-normal text-muted sm:text-xs sm:tracking-[.16em]">Program</p>
              <p className="mt-0 font-medium max-sm:text-sm sm:mt-2">PPL Hypertrophy</p>
            </div>
            <div>
              <p className="text-[8px] uppercase tracking-normal text-muted sm:text-xs sm:tracking-[.16em]">Version</p>
              <p className="mt-0 flex min-h-6 items-center font-medium sm:mt-2">{planLoading || activeVersion == null ? <span className="text-muted">Loading…</span> : `Version ${activeVersion}`}</p>
            </div>
            <div>
              <p className="text-[8px] uppercase tracking-normal text-muted sm:text-xs sm:tracking-[.16em]">Duration</p>
              <p className="mt-0 font-medium sm:mt-2">16 weeks</p>
            </div>
          </div>
          <div className="mt-8 sm:mt-7">
            <p className="text-[8px] uppercase tracking-normal text-muted sm:text-xs sm:tracking-[.16em]">Active block</p>
            <p className="mt-0 text-2xl font-medium sm:mt-2">
              Week 01 <span className="text-sm font-normal text-muted">of 16</span>
            </p>
          </div>
          {configured && user && (
            <div className="mt-10 border-t border-line/50 pt-6">
              <p className="text-[8px] uppercase tracking-normal text-muted sm:text-xs sm:tracking-[.16em]">Signed in account</p>
              <div className="mt-0 flex flex-wrap items-start justify-between gap-4 sm:mt-3 sm:items-center">
                <p className="text-sm font-medium text-ink">{user.email}</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted">Sync status</span>
                <SyncStatus />
              </div>
            </div>
          )}
        </section>
      )}
      {active === "appearance" && (
        <section>
          <h2 className="hidden text-xl font-medium sm:block">Appearance</h2>
          <p className="max-sm:pt-3 sm:mt-2 text-sm text-muted">
            Mode and font for the whole workspace. Crimson red is the fixed highlight accent.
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
            Export JSON or CSV directly from your Supabase records, or restore a JSON backup.
          </p>
          <div className="mt-6 max-w-xl space-y-1.5">
            {(
              [
                {
                  key: "json",
                  title: "Export JSON",
                  meta: "Full backup",
                  description: "Download all workouts, measurements, and active program data in a restorable JSON file.",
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
                  key: "restore",
                  title: "Restore JSON",
                  meta: "Import backup",
                  description: "Import a previously exported JSON backup file to restore your workout and measurement records.",
                  actionLabel: busy === "restore" ? "Restoring…" : "Restore JSON",
                  destructive: false,
                  onAction: () => fileInputRef.current?.click(),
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
                      ? "is-expanded bg-[hsl(0deg_0%_83.17%_/_20%)]"
                      : "bg-transparent"
                  }`}
                >
                  <button
                    type="button"
                    data-no-press
                    aria-expanded={isExpanded}
                    onClick={() => {
                      setBackupExpanded(item.key);
                      if (item.key !== "delete") setConfirmDeleteAll(false);
                    }}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-ink"
                  >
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
                  </button>
                  <div
                    className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-[650ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                      isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                    inert={!isExpanded}
                  >
                    <div className="min-h-0 overflow-hidden px-3.5">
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
                  </div>
                </div>
              );
            })}
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(event) => void handleRestoreFile(event)}
              className="sr-only"
            />
          </div>
        </section>
      )}
    </SectionPageLayout>
  );
}
