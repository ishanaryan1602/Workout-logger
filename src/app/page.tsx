import { HeroSplit, StatCard } from "@/components/ui";
import { DashboardStats } from "./dashboard-stats";
import { DashboardFocus } from "./dashboard-focus";
import { DashboardProgramChart } from "./dashboard-program-chart";
import { DashboardNextSession } from "./dashboard-next-session";

export default function Dashboard() {
  return <>
    <HeroSplit className="mb-7" left={<DashboardNextSession />} right={<DashboardProgramChart />} />
    <section className="mb-7 grid gap-4 sm:grid-cols-3"><DashboardStats /><StatCard label="Current program" iconTone="caution" icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16M6 17V7l6-3 6 3v10M9 17v-5h6v5"/></svg>} value="PPL Hypertrophy" valueClassName="text-xl" meta="Version 1 · target effort 1 RIR" /></section>
    <section className="grid gap-7 lg:grid-cols-2"><DashboardFocus /></section>
  </>;
}
