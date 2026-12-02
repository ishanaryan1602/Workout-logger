"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { SectionPageLayout } from "@/components/section-page-layout";
import { SyncStatus } from "@/components/sync-status";
import { ThemeSettings } from "@/components/theme-settings";
import { downloadBackup, restoreBackupJson } from "@/features/backup/export-restore";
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
  const [busy, setBusy] = useState<"json" | "csv" | "restore" | null>(null);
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
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleExport("json")}
              className="card-btn rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            >
              {busy === "json" ? "Exporting…" : "Export JSON"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleExport("csv")}
              className="card-btn-secondary rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            >
              {busy === "csv" ? "Exporting…" : "Export CSV"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => fileInputRef.current?.click()}
              className="card-btn-secondary rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            >
              {busy === "restore" ? "Restoring…" : "Restore JSON"}
            </button>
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
