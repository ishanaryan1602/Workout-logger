"use client";

import { isAtScrollEnd } from "@/lib/scroll-end";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Route } from "next";
import { addMonths, endOfMonth, format, isAfter, isValid, parseISO, startOfMonth, startOfToday, subMonths } from "date-fns";
import {
  House, Settings, Plus, ListFilter, ChevronRight, Check, X, Ellipsis, Pencil, FilePen, Eye, Trash2,
  CalendarDays,
  ChevronLeft,
  ArrowUpRight,
  DatabaseBackup,
  Dumbbell,
  Play,
  Clock7,
  RotateCcwClock,
  Landmark,
  NotebookText,
  Layers,
  LogOut, DoorClosed,
  CircleUserRound,
  ClipboardPlus,
  Ruler,
  Palette,
  UserRound,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { PhoneMenu } from "@/components/phone-menu";
import { GlassDialog } from "@/components/glass-dialog";
import { useWorkoutProgram } from "@/features/workouts/data/program-context";
import { distinctProgramDays } from "@/features/workouts/data/program-repository";
import { listMeasurements } from "@/features/measurements/repository";
import { listWorkouts } from "@/features/workouts/repository";
import { notifyRouteNavigation } from "@/lib/route-loader";
import { aboveNav, dismissToast, getToastsSnapshot, subscribeToasts, toast, type ToastItem } from "@/lib/toast";
import { useAuth } from "@/components/auth-provider";
import { Calendar } from "@/components/calendar";

/** A page asks the mobile nav to morph into a confirm prompt; it answers via form:confirm-history-delete. */
type NavConfirmTarget = { id: string; message: string; note?: string; confirmLabel?: string; busyLabel?: string };

type DropdownEntry = {
  label: string;
  description: string;
  points: readonly string[];
  href: string;
  icon: "calendar" | "workouts" | "templates" | "history" | "measurements" | "program" | "account" | "appearance" | "backup";
};

type NavSection = {
  key: string;
  label: string;
  href?: string;
  match: (pathname: string) => boolean;
  items?: readonly DropdownEntry[];
  columns?: 1 | 2;
};

type WorkoutSummaryItem = {
  dayKey: string;
  startedAt: string;
  completedAt?: string;
};

type MeasurementSummaryItem = {
  measuredAt: string;
  bodyWeightKg?: number;
};

function formatSummaryDate(raw: string | undefined) {
  if (!raw) return null;
  const parsed = parseISO(raw);
  return isValid(parsed) ? format(parsed, "d MMM yyyy") : null;
}

const baseNavSections: readonly NavSection[] = [
  {
    key: "dashboard",
    label: "Home",
    href: "/",
    match: (pathname) => pathname === "/",
  },
  {
    key: "training",
    label: "Training",
    href: "/training",
    match: (pathname) => pathname.startsWith("/training"),
    columns: 2,
    items: [
      {
        label: "Calendar",
        description: "Schedule workouts and measurement check-ins",
        points: ["0 workouts this month", "0 check-ins this month"],
        href: "/training?section=calendar",
        icon: "calendar",
      },
      {
        label: "Workouts",
        description: "Browse split templates and set prescriptions",
        points: ["Push · Pull · Legs + Shoulders", "Push + Quads", "Pull + Hamstrings + Shoulders"],
        href: "/training?section=workouts",
        icon: "templates",
      },
      {
        label: "Workout history",
        description: "Review completed sessions and progressive overload",
        points: ["No sessions yet", "0 logged workouts"],
        href: "/training?section=workout-history",
        icon: "history",
      },
      {
        label: "Measurement history",
        description: "Track body weight and circumference check-ins",
        points: ["No check-ins yet", "0 logged check-ins"],
        href: "/training?section=measurement-history",
        icon: "measurements",
      },
    ],
  },
  {
    key: "workouts",
    label: "Workouts",
    match: (pathname) => pathname.startsWith("/workouts"),
    columns: 2,
    items: [
      {
        label: "Push workout",
        description: "Incline & flat press, recline curl, lateral raise & crunch",
        points: [],
        href: "/workouts/push-a/details",
        icon: "workouts",
      },
      {
        label: "Pull workout",
        description: "Lat pulldown, triceps pushdown, rows, Kelso shrugs & curls",
        points: [],
        href: "/workouts/pull-a/details",
        icon: "workouts",
      },
      {
        label: "Legs + Shoulders workout",
        description: "Shoulder press, leg press, RDLs, shrugs & adduction",
        points: [],
        href: "/workouts/legs-a/details",
        icon: "workouts",
      },
      {
        label: "Push + Quads workout",
        description: "Push work with single-leg extensions and lateral raises",
        points: [],
        href: "/workouts/push-b/details",
        icon: "workouts",
      },
      {
        label: "Pull + Hamstrings + Shoulders workout",
        description: "Pull work with shoulder press, leg curl and rear delts",
        points: [],
        href: "/workouts/pull-b/details",
        icon: "workouts",
      },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    href: "/settings",
    match: (pathname) => pathname.startsWith("/settings") || pathname === "/program",
    columns: 1,
    items: [
      {
        label: "Program",
        description: "Active plan and block details",
        points: ["Active program · 16-week split", "Current block · Week 01"],
        href: "/settings#program",
        icon: "program",
      },
      {
        label: "Account",
        description: "Signed-in email and session details",
        points: [],
        href: "/settings#account",
        icon: "account",
      },
      {
        label: "Appearance",
        description: "Light or dark theme mode and typography",
        points: ["Mode · Dark", "Font · Poppins"],
        href: "/settings#appearance",
        icon: "appearance",
      },
      {
        label: "Backup & restore",
        description: "Export local workouts and measurements as JSON or CSV",
        points: ["0 workouts ready", "0 check-ins ready"],
        href: "/settings#backup",
        icon: "backup",
      },
    ],
  },
];

const MotionLink = motion.create(Link);
type MegaItemState = "hidden" | "fresh" | "enter-right" | "enter-left" | "exit-left" | "exit-right";
// Desktop mega-menu cards: slide in/out in the direction of travel with a short stagger; a fresh open drops them in (phones: a blurred drop).
function megaItemMotion(state: MegaItemState, index: number, count: number, reduced: boolean) {
  const rest = { opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" };
  const instant = { transition: { duration: 0 } };
  if (state === "hidden" || reduced) return { animate: state === "hidden" ? { ...rest, opacity: 0 } : rest, ...instant };
  const phone = typeof window !== "undefined" && window.matchMedia("(width < 640px)").matches;
  const last = count - 1 - index;
  if (state === "fresh") return phone
    ? { animate: { ...rest, opacity: [0, 1], y: [-8, 0], filter: ["blur(2px)", "blur(0px)"] }, transition: { duration: 0.1085, delay: 0.7 * (11 + index * 12.5) / 1000, ease: [0.22, 1, 0.36, 1] as const } }
    : { animate: { ...rest, opacity: [0, 1], y: [10, 0] }, transition: { duration: 0.168, delay: 0.7 * (11 + index * 12.5) / 1000, ease: [0.22, 1, 0.36, 1] as const } };
  if (state === "enter-right" || state === "enter-left") return {
    animate: { ...rest, opacity: [0, 1], scale: [0.96, 1], x: [state === "enter-right" ? 140 : -140, 0] },
    transition: { duration: 0.168, delay: 0.7 * (19 + (state === "enter-right" ? index : last) * 11) / 1000, ease: [0.16, 1, 0.3, 1] as const },
  };
  return {
    animate: { ...rest, opacity: 0, scale: 0.96, x: state === "exit-left" ? -140 : 140 },
    transition: { duration: 0.14, delay: (state === "exit-left" ? index : last) * 0.0079, ease: [0.32, 0, 0.67, 0] as const },
  };
}
const dropdownIcons = {
  calendar: CalendarDays,
  workouts: NotebookText,
  templates: Layers,
  history: RotateCcwClock,
  measurements: RotateCcwClock,
  program: Layers,
  account: UserRound,
  appearance: Palette,
  backup: DatabaseBackup,
} as const;

const NO_TOASTS: ToastItem[] = [];

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut, user } = useAuth();
  const userEmail = user?.email;
  const { current, next } = useWorkoutProgram();
  const activeProgram = current(new Date());
  const navSections = useMemo<readonly NavSection[]>(() => baseNavSections.map((section) => {
    if (section.key === "settings" && userEmail) section = {
      ...section,
      items: section.items?.map((item) => item.label === "Account" ? { ...item, points: [userEmail] } : item),
    };
    if (!activeProgram) return section;
    if (section.key === "workouts") return {
      ...section,
      items: distinctProgramDays(activeProgram)
        .map((day) => ({
          label: day.label,
          description: `${day.exercises.length} exercises · ${day.exercises.reduce((total, exercise) => total + exercise.sets, 0)} sets`,
          points: [day.exercises.slice(0, 3).map((exercise) => exercise.name).join(" · "), day.exercises.length + " exercises"],
          href: `/workouts/${day.dayKey}/details`,
          icon: "workouts" as const,
        })),
    };
    if (section.key === "training") return {
      ...section,
      items: section.items?.map((item) => item.label === "Workouts"
        ? { ...item, points: distinctProgramDays(activeProgram).map((day) => day.label) }
        : item),
    };
    if (section.key === "settings") return {
      ...section,
      items: section.items?.map((item) => item.label === "Program"
        ? { ...item, points: [`Version ${activeProgram.version} · ${activeProgram.durationWeeks}-week plan`, "Database-backed workout catalog"] }
        : item),
    };
    return section;
  }), [activeProgram, userEmail]);
  const megaSections = useMemo(() => navSections.filter((section) => Boolean(section.items?.length)), [navSections]);
  const [signingOut, setSigningOut] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [monthsOpen, setMonthsOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const [recordMorph, setRecordMorph] = useState<null | "delete" | "date" | "signout" | "export" | "unit" | "days" | "remove" | "add" | "toast">(null);
  // Toasts that float above the mobile nav morph the nav instead: a card with a Dismiss button at the bottom right.
  const toastItems = useSyncExternalStore(subscribeToasts, getToastsSnapshot, () => NO_TOASTS);
  const navToast = [...toastItems].reverse().find((item) => item.placement === "above-nav");
  const previousRecordMorph = useRef(recordMorph);
  // A toast in the nav survives the page change that usually follows a save (nav-closing effects skip it).
  const toastHold = useRef(false);
  toastHold.current = Boolean(navToast);
  function closeQuickUnlessToast() { if (!toastHold.current) setQuickOpen(false); }
  // Right after signing in, the nav morphs into the welcome toast.
  useEffect(() => {
    if (!user || !sessionStorage.getItem("form:signed-in")) return;
    // Wait out the nav's own on-load cleanup (it closes any open card), or the toast would vanish in a blink.
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem("form:signed-in");
      toast.success("Signed in", "Welcome back.", aboveNav);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [user]);
  const confirmRecordDelete = recordMorph === "delete";
  const recordDateOpen = recordMorph === "date";
  const isMorphingCard = recordMorph !== null;
  const [recordDateMonth, setRecordDateMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [recordDateDirection, setRecordDateDirection] = useState<"stack" | "next" | "previous">("stack");
  const recordDateSwipeStart = useRef<number | null>(null);
  // The tapped day is only a preview until Save.
  const [recordDatePick, setRecordDatePick] = useState<Date>(() => startOfToday());
  const [recordDeleteBusy,setRecordDeleteBusy] = useState(false);
  const [recordDeleteError,setRecordDeleteError] = useState(false);
  const [settlingFromDelete, setSettlingFromDelete] = useState(false);
  useEffect(() => {
    if (!settlingFromDelete) return;
    const timer = window.setTimeout(() => setSettlingFromDelete(false), 250);
    return () => window.clearTimeout(timer);
  }, [settlingFromDelete]);
  const [historyDeleteTarget, setHistoryDeleteTarget] = useState<NavConfirmTarget | null>(null);
  useEffect(() => {
    const openDate = (event: Event) => {
      const raw = (event as CustomEvent<{ date?: string }> | undefined)?.detail?.date;
      const parsed = raw ? parseISO(raw) : new Date();
      setRecordDateMonth(startOfMonth(isValid(parsed) ? parsed : new Date()));
      setRecordDatePick(isValid(parsed) ? parsed : new Date());
      setRecordDateDirection("stack");
      setRecordMorph("date");
      setQuickOpen(true);
    };
    window.addEventListener("form:open-record-date", openDate);
    return () => window.removeEventListener("form:open-record-date", openDate);
  }, []);
  useEffect(() => {
    const openHistoryDelete = (event: Event) => {
      const detail = (event as CustomEvent<NavConfirmTarget>).detail;
      if (!detail?.id) return;
      setHistoryDeleteTarget(detail);
      setRecordDeleteError(false);
      setRecordMorph("delete");
      setQuickOpen(true);
    };
    window.addEventListener("form:open-history-delete", openHistoryDelete);
    return () => window.removeEventListener("form:open-history-delete", openHistoryDelete);
  }, []);
  // Settings asks for the export choice; the picked format goes back via form:export.
  useEffect(() => {
    const openExport = () => { setRecordMorph("export"); setQuickOpen(true); };
    window.addEventListener("form:open-export", openExport);
    return () => window.removeEventListener("form:open-export", openExport);
  }, []);
  // The program editor asks for a weight unit; the choice goes back via form:unit-pick.
  const [unitCurrent, setUnitCurrent] = useState<"kg" | "plates">("kg");
  useEffect(() => {
    const openUnit = (event: Event) => { setUnitCurrent((event as CustomEvent<"kg" | "plates">).detail); setRecordMorph("unit"); setQuickOpen(true); };
    window.addEventListener("form:open-unit", openUnit);
    return () => window.removeEventListener("form:open-unit", openUnit);
  }, []);
  // The program editor asks for a day's weekdays; each tap goes back via form:weekday-toggle.
  const [pickedDays, setPickedDays] = useState<number[]>([]);
  useEffect(() => {
    const openDays = (event: Event) => { setPickedDays((event as CustomEvent<number[]>).detail); setRecordMorph("days"); setQuickOpen(true); };
    window.addEventListener("form:open-weekdays", openDays);
    return () => window.removeEventListener("form:open-weekdays", openDays);
  }, []);
  // The program editor asks to remove a day or exercise (a day can also be renamed here); the answer goes back via form:remove-confirm / form:rename.
  const [removeTarget, setRemoveTarget] = useState<{ title: string; rename: boolean; rowId?: string }>({ title: "", rename: false });
  useEffect(() => {
    const openRemove = (event: Event) => { setRemoveTarget((event as CustomEvent<{ title: string; rename: boolean; rowId?: string }>).detail); setRecordMorph("remove"); setQuickOpen(true); };
    window.addEventListener("form:open-remove", openRemove);
    return () => window.removeEventListener("form:open-remove", openRemove);
  }, []);
  // The program editor asks to add an exercise: it hands over the catalog, the pick goes back via form:add-exercise.
  const [addCatalog, setAddCatalog] = useState<{ id: string; name: string; body_part: string | null }[]>([]);
  useEffect(() => {
    const openAdd = (event: Event) => { setAddCatalog((event as CustomEvent<typeof addCatalog>).detail); setRecordMorph("add"); setQuickOpen(true); };
    window.addEventListener("form:open-add-exercise", openAdd);
    return () => window.removeEventListener("form:open-add-exercise", openAdd);
  }, []);
  function toggleDay(weekday: number) {
    setPickedDays((days) => days.includes(weekday) ? days.filter((day) => day !== weekday) : [...days, weekday]);
    window.dispatchEvent(new CustomEvent("form:weekday-toggle", { detail: weekday }));
  }
  function closeDays() { setRecordMorph(null); setQuickOpen(false); }
  function cancelRemove() {
    const rowId = removeTarget.rowId;
    setRecordMorph(null);
    setQuickOpen(false);
    if (rowId) window.dispatchEvent(new CustomEvent("form:remove-cancel", { detail: rowId }));
  }
  function chooseUnit(unit: "kg" | "plates") {
    setRecordMorph(null);
    setQuickOpen(false);
    window.dispatchEvent(new CustomEvent("form:unit-pick", { detail: unit }));
  }
  function chooseExport(format: "json" | "csv") {
    setRecordMorph(null);
    setQuickOpen(false);
    window.dispatchEvent(new CustomEvent("form:export", { detail: format }));
  }
  useEffect(() => {
    const result = (event: Event) => {const success = (event as CustomEvent<{success:boolean}>).detail.success;setRecordDeleteBusy(false);setRecordDeleteError(!success);if(success){setHistoryDeleteTarget(null);setRecordMorph(null);setQuickOpen(false);}};
    window.addEventListener("form:workout-delete-result",result);
    return () => window.removeEventListener("form:workout-delete-result",result);
  },[]);
  useEffect(() => {
    const was = previousRecordMorph.current;
    previousRecordMorph.current = recordMorph;
    if (!window.matchMedia("(width < 640px)").matches) return;
    // The card was closed some other way (tap outside, another card): the toast is dismissed with it.
    if (was === "toast" && recordMorph !== "toast" && navToast) { dismissToast(navToast.id); return; }
    if (navToast && recordMorph === null) { setMobileSection(null); setRecordMorph("toast"); setQuickOpen(true); }
    else if (!navToast && recordMorph === "toast") { setRecordMorph(null); setQuickOpen(false); }
  }, [navToast?.id, recordMorph]);
  useEffect(() => {if(!quickOpen){setMonthsOpen(false);setHistoryDeleteTarget(null);setRecordMorph(null);setRecordDeleteError(false);}},[quickOpen]);
  const [datePickerOpen,setDatePickerOpen] = useState(false);
  useEffect(() => {
    const sync = (event: Event) => {const open = Boolean((event as CustomEvent<boolean>).detail);setDatePickerOpen(open);if(open)setQuickOpen(false);};
    window.addEventListener("form:date-picker-state",sync);
    return () => window.removeEventListener("form:date-picker-state",sync);
  },[]);
  useEffect(() => {
    const showActions = () => {setMobileSection(null);setQuickOpen(true);};
    window.addEventListener("form:date-picker-selected",showActions);
    return () => window.removeEventListener("form:date-picker-selected",showActions);
  },[]);
  const [deleteModal,setDeleteModal] = useState({open:false,busy:false});
  useEffect(() => {
    const sync = (event: Event) => {const detail = (event as CustomEvent<{open:boolean;busy:boolean}>).detail;setDeleteModal(detail);if(detail.open) setQuickOpen(false);};
    window.addEventListener("form:history-delete-modal",sync);
    return () => window.removeEventListener("form:history-delete-modal",sync);
  },[]);
  const [trainingSection,setTrainingSection] = useState("");
  const [trainingLogMode,setTrainingLogMode] = useState(false);
  const [historyContext,setHistoryContext] = useState<{kind:string;loading:boolean;failed:boolean;months:{key:string;label:string}[];activeMonth:string|null;selected?:{id:string;editHref:string;viewHref:string}|null}|null>(null);
  useEffect(() => {
    const sync = () => {const params = new URLSearchParams(window.location.search);setTrainingSection(params.get("section") ?? "calendar");setTrainingLogMode(params.get("mode") === "log");closeQuickUnlessToast();window.dispatchEvent(new Event("form:request-history-context"));};
    const receive = (event: Event) => setHistoryContext((event as CustomEvent).detail);
    window.addEventListener("form:history-context",receive);
    window.addEventListener("form:section-sync",sync);
    window.addEventListener("popstate",sync);
    sync();
    return () => {window.removeEventListener("form:history-context",receive);window.removeEventListener("form:section-sync",sync);window.removeEventListener("popstate",sync);};
  },[pathname]);
  const onWorkoutList = pathname.startsWith("/training") && trainingSection === "workouts" && !trainingLogMode;
  const historyKind = pathname.startsWith("/training") ? trainingSection === "workout-history" ? "workout" : trainingSection === "measurement-history" ? "measurement" : null : null;
  const currentHistory = historyContext?.kind === historyKind ? historyContext : null;
  const emptyMeasurement = historyKind === "measurement" && currentHistory && !currentHistory.loading && !currentHistory.failed && !currentHistory.months.length;
  const detailMatch = pathname.match(/^\/workouts\/([^/]+)\/details\/?$/);
  const settingsAction = pathname.startsWith("/settings");
  const programEditor = pathname === "/program";
  const [pageHash, setPageHash] = useState("");
  useEffect(() => {
    const sync = () => setPageHash(window.location.hash.slice(1));
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("form:section-sync", sync);
    return () => {window.removeEventListener("hashchange", sync); window.removeEventListener("form:section-sync", sync);};
  }, [pathname]);
  // Menu entry is "current" by section (training), hash (settings; defaults to the first) or page (workouts).
  const itemCurrent = (href: string) => {
    const [path, query] = href.split("?");
    if (query?.startsWith("section=")) return pathname.startsWith("/training") && trainingSection === query.slice(8).split("&")[0];
    const [base, hash] = path.split("#");
    if (hash) return pathname.startsWith(base) && (pageHash || "program") === hash;
    return pathname.startsWith(base.replace(/\/details$/, ""));
  };
  const [tappedWorkout,setTappedWorkout] = useState<{id:string;editHref:string;viewHref:string}|null>(null);
  const skipClearHistoryRef = useRef(false);
  useEffect(() => {
    const open = (event: Event) => {setTappedWorkout((event as CustomEvent<{id:string;editHref:string;viewHref:string}>).detail);setMobileSection(null);setQuickOpen(true);};
    window.addEventListener("form:open-history-actions",open);
    return () => window.removeEventListener("form:open-history-actions",open);
  },[]);
  useEffect(() => {if (!quickOpen) {setTappedWorkout(null);if (skipClearHistoryRef.current) {skipClearHistoryRef.current = false;return;}window.dispatchEvent(new Event("form:clear-history-selection"));}},[quickOpen,pathname]);
  const selectedWorkout = tappedWorkout ?? (historyKind === "workout" ? currentHistory?.selected : null);
  const [signOutDialog, setSignOutDialog] = useState(false);
  // Every Sign out button asks first: phones morph the nav like the delete confirmation, wider screens get a dialog.
  // The section menu the confirmation came from, so Cancel can go back to it; null means the + menu.
  const signOutFrom = useRef<string | null>(null);
  function cancelSignOut() {
    setRecordMorph(null);
    if (signOutFrom.current) {setQuickOpen(false);setMobileSection(signOutFrom.current);}
  }
  function requestSignOut() {
    signOutFrom.current = mobileSection;
    setMobileSection(null);
    closeMenu();
    if (window.matchMedia("(width < 640px)").matches) {setRecordMorph("signout");setQuickOpen(true);return;}
    setSignOutDialog(true);
  }
  async function confirmSignOut() {
    setSigningOut(true);
    try {await signOut();setSignOutDialog(false);setRecordMorph(null);setQuickOpen(false);} finally {setSigningOut(false);}
  }
  // On a rest day this opens the next scheduled workout, logged under today.
  function logTodaysWorkout() {
    const scheduled = next(new Date());
    if (!scheduled) return;
    const query = scheduled.isToday ? `?date=${format(scheduled.date, "yyyy-MM-dd")}` : "";
    notifyRouteNavigation();
    router.push(`/workouts/${scheduled.day.dayKey}${query}` as Route);
  }
  const workoutRecord = /^\/workouts\/[^/]+\/history\/[^/]+\/?$/.test(pathname);
  const [recordEditing,setRecordEditing] = useState(false);
  useEffect(() => {
    const sync = (event: Event) => setRecordEditing(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener("form:workout-record-mode",sync);
    window.dispatchEvent(new Event("form:request-workout-record-mode"));
    return () => window.removeEventListener("form:workout-record-mode",sync);
  },[pathname]);
  const selectingWorkoutToLog = (pathname.startsWith("/training") || pathname.startsWith("/log")) && trainingSection === "workouts" && trainingLogMode;
  const loggingWorkout = /^\/workouts\/[^/]+$/.test(pathname);
  const [measurementRecordState,setMeasurementRecordState] = useState<{record:boolean;editing:boolean}>({record:false,editing:false});
  useEffect(() => {
    const sync = (event: Event) => setMeasurementRecordState((event as CustomEvent<{record:boolean;editing:boolean}>).detail ?? {record:false,editing:false});
    window.addEventListener("form:measurement-record-mode",sync);
    window.dispatchEvent(new Event("form:request-measurement-record-mode"));
    return () => window.removeEventListener("form:measurement-record-mode",sync);
  },[pathname]);
  // Viewing or editing a saved measurement gets the same record menu as a saved session.
  const measurementRecord = pathname === "/measurements" && measurementRecordState.record;
  const loggingMeasurement = pathname === "/measurements" && !measurementRecord;
  const [workoutActive, setWorkoutActive] = useState(false);
  useEffect(() => {
    if (pathname !== "/") {
      setWorkoutActive(false);
      return;
    }
    const syncActive = () => {
      const root = document.getElementById("dashboard-workout");
      setWorkoutActive(root?.getAttribute("data-workout-active") === "true");
    };
    syncActive();
    const observer = new MutationObserver(syncActive);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-workout-active"] });
    window.addEventListener("form:draft-change", syncActive);
    return () => {
      observer.disconnect();
      window.removeEventListener("form:draft-change", syncActive);
    };
  }, [pathname]);
  const quickIconKey = settingsAction || programEditor || (pathname === "/" && workoutActive) ? "ellipsis" : selectedWorkout || workoutRecord || measurementRecord || loggingMeasurement || loggingWorkout || selectingWorkoutToLog ? "ellipsis" : detailMatch ? "arrow" : emptyMeasurement ? "clipboard" : historyKind ? "filter" : "plus";
  const QuickIcon = settingsAction || programEditor || (pathname === "/" && workoutActive) ? Ellipsis : selectedWorkout || workoutRecord || measurementRecord || loggingMeasurement || loggingWorkout || selectingWorkoutToLog ? Ellipsis : detailMatch ? ArrowUpRight : emptyMeasurement ? FilePen : historyKind ? ListFilter : Plus;

  // Mobile liquid morph: a single surface whose real box (not a scale transform) moves between
  // the + button, the action menu, the full-width cards and the pill, so nothing ever gets swapped.
  const mobileNavRef = useRef<HTMLDivElement>(null);
  const [mobileNavWidth, setMobileNavWidth] = useState(0);
  // Action menus opened from the right-hand nav button open like the mega menus (CSS popover);
  // only the date picker and delete confirmation use the morph surface.
  const signOutMenu = settingsAction && !workoutRecord;
  const morphMode: "idle" | "menu" | "date" | "delete" | "signout" | "export" | "unit" | "days" | "remove" | "add" | "toast" = recordMorph ?? "idle";
  useLayoutEffect(() => {
    const nav = mobileNavRef.current;
    if (!nav) return;
    const measure = () => setMobileNavWidth(nav.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  const [draftActions, setDraftActions] = useState<{action:string;label:string;disabled:boolean}[]>([]);
  useEffect(() => {
    if (!quickOpen) return;
    const sync = () => setDraftActions(Array.from(document.querySelectorAll<HTMLButtonElement>('#dashboard-workout[data-workout-active="true"] button[data-workout-action]')).map(b => ({action:b.dataset.workoutAction!,label:b.textContent?.trim() ?? "",disabled:b.disabled})));
    sync();
    const root = document.getElementById("dashboard-workout");
    const observer = new MutationObserver(sync);
    if (root) observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled","data-workout-active"]});
    return () => observer.disconnect();
  }, [quickOpen, pathname]);
  const [mobileSection, setMobileSection] = useState<string | null>(null);
  useEffect(() => {
    const open = () => {setMobileSection(null);setQuickOpen(true);};
    window.addEventListener("form:open-workout-actions",open);
    return () => window.removeEventListener("form:open-workout-actions",open);
  }, []);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollHidden, setScrollHidden] = useState(false);
  const [exitingMenu, setExitingMenu] = useState<string | null>(null);
  const [slideDir, setSlideDir] = useState<1 | -1 | 0>(0);
  const [nextWorkoutHref, setNextWorkoutHref] = useState("/workouts/push-a");
  const [workouts, setWorkouts] = useState<WorkoutSummaryItem[]>([]);
  const [measurements, setMeasurements] = useState<MeasurementSummaryItem[]>([]);
  const [appearancePrefs, setAppearancePrefs] = useState({ mode: "Dark", font: "Poppins" });

  const [hoverBox, setHoverBox] = useState<{
    left: number;
    width: number;
    ready: boolean;
    animated: boolean;
  }>({ left: 0, width: 0, ready: false, animated: false });

  const [megaHeight, setMegaHeight] = useState(0);

  const linksRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Record<string, HTMLElement | null>>({});
  const panelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevMenuRef = useRef<string | null>(null);
  const prevHeightRef = useRef(0);
  const closeTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const activeSectionKey =
    navSections.find((section) => section.match(pathname))?.key ?? navSections[0].key;
  const highlightedKey = hoveredKey ?? openMenu ?? activeSectionKey;
  const surfaceOpen = Boolean(openMenu);

  function cancelExit() {
    if (exitTimerRef.current != null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }

  function cancelClose() {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function scheduleClose() {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      cancelExit();
      setHoveredKey(null);
      setOpenMenu(null);
      setExitingMenu(null);
      setSlideDir(0);
      prevMenuRef.current = null;
    }, 150);
  }

  function activateSection(section: NavSection) {
    cancelClose();
    setHoveredKey(section.key);

    if (!section.items?.length) {
      cancelExit();
      setOpenMenu(null);
      setExitingMenu(null);
      setSlideDir(0);
      prevMenuRef.current = null;
      return;
    }

    const prevKey = prevMenuRef.current;
    if (window.matchMedia("(width < 640px)").matches) {
      cancelExit();
      setExitingMenu(null);
      setSlideDir(0);
    } else if (prevKey && prevKey !== section.key) {
      const prevIdx = navSections.findIndex((item) => item.key === prevKey);
      const nextIdx = navSections.findIndex((item) => item.key === section.key);
      setSlideDir(nextIdx >= prevIdx ? 1 : -1);
      cancelExit();
      setExitingMenu(prevKey);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        setExitingMenu(null);
      }, 360);
    } else if (!prevKey) {
      cancelExit();
      setExitingMenu(null);
      setSlideDir(0);
    }

    prevMenuRef.current = section.key;
    setOpenMenu(section.key);
  }

  function closeMenu() {
    cancelClose();
    cancelExit();
    setOpenMenu(null);
    setExitingMenu(null);
    setHoveredKey(null);
    setSlideDir(0);
    prevMenuRef.current = null;
  }

  useEffect(() => {
    let lastY = Math.max(0, window.scrollY);
    let distance = 0;
    let frame = 0;
    const syncScroll = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      lastY = y;
      setIsScrolled(y > 0);
      if (y <= 8 || !window.matchMedia("(max-width: 639px)").matches) {
        distance = 0;
        setScrollHidden(false);
        return;
      }
      if (delta === 0) return;
      distance = Math.sign(delta) === Math.sign(distance) ? distance + delta : delta;
      if (Math.abs(distance) >= 8) {
        setScrollHidden(distance > 0);
        distance = 0;
      }
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(syncScroll); };
    setIsScrolled(lastY > 0);
    setScrollHidden(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);

  useEffect(() => {
    closeMenu();
    closeQuickUnlessToast();
    setMobileSection(null);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && prevMenuRef.current) {
        const trigger = triggerRefs.current[prevMenuRef.current];
        closeMenu();
        trigger?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      cancelClose();
      cancelExit();
    };
  }, []);
  useEffect(() => {
    // Warm common routes after initial rendering, not during the critical load.
    const routes = ["/", "/training", "/settings"] as Route[];
    let index = 0;
    let timer: number;
    const warm = () => {
      const route = routes[index++];
      if (route && route !== window.location.pathname) router.prefetch(route);
      if (index < routes.length) timer = window.setTimeout(warm, 350);
    };
    timer = window.setTimeout(warm, 1000);
    return () => window.clearTimeout(timer);
  }, [router]);

  useEffect(() => {
    Promise.all([listWorkouts(), listMeasurements()])
      .then(([workoutRows, measurementRows]) => {
        setWorkouts(workoutRows);
        setNextWorkoutHref(`/workouts/${next(new Date())?.day.dayKey ?? "push-a"}`);
        setMeasurements(measurementRows);
      })
      .catch(() => undefined);
  }, [pathname]);

  useEffect(() => {
    const syncAppearance = () => {
      try {
        const savedMode = localStorage.getItem("form-mode");
        const mode =
          savedMode === "light" ? "Light" : savedMode === "system" ? "System" : "Dark";
        const fontId = document.documentElement.dataset.font || localStorage.getItem("form-font");
        const font =
          fontId === "inter" ? "Inter" : fontId === "roboto" ? "Roboto" : "Poppins";
        setAppearancePrefs({ mode, font });
      } catch {
        setAppearancePrefs({ mode: "Dark", font: "Poppins" });
      }
    };
    syncAppearance();
  }, [openMenu, pathname]);

  const dynamicPoints: Record<string, readonly string[]> = (() => {
    const currentMonthKey = format(new Date(), "yyyy-MM");
    const workoutsThisMonth = workouts.filter((item) => {
      const date = formatSummaryDate(item.startedAt) ? parseISO(item.startedAt) : null;
      return date ? format(date, "yyyy-MM") === currentMonthKey : false;
    }).length;
    const measurementsThisMonth = measurements.filter((item) => {
      const date = formatSummaryDate(item.measuredAt) ? parseISO(item.measuredAt) : null;
      return date ? format(date, "yyyy-MM") === currentMonthKey : false;
    }).length;

    const latestWorkout = [...workouts].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    )[0];
    const latestMeasurement = [...measurements].sort(
      (a, b) => new Date(b.measuredAt).getTime() - new Date(a.measuredAt).getTime()
    )[0];

    const lastWorkoutDate = formatSummaryDate(latestWorkout?.startedAt);
    const lastMeasurementDate = formatSummaryDate(latestMeasurement?.measuredAt);

    return {
      "/training?section=calendar": [
        `${workoutsThisMonth} workouts this month`,
        `${measurementsThisMonth} check-ins this month`,
      ],
      "/training?section=workout-history": [
        lastWorkoutDate ? `Last · ${lastWorkoutDate}` : "No sessions yet",
        `${workouts.length} logged workouts`,
      ],
      "/training?section=measurement-history": [
        lastMeasurementDate ? `Last · ${lastMeasurementDate}` : "No check-ins yet",
        `${measurements.length} logged check-ins`,
      ],
      "/settings#appearance": [
        `Mode · ${appearancePrefs.mode}`,
        `Font · ${appearancePrefs.font}`,
      ],
      "/settings#backup": [
        `${workouts.length} workouts ready`,
        `${measurements.length} check-ins ready`,
      ],
    };
  })();

  useLayoutEffect(() => {
    let rafId = 0;

    const updateHoverBox = () => {
      const triggerEl = triggerRefs.current[highlightedKey];
      const containerEl = linksRef.current;
      if (!triggerEl || !containerEl) return;

      const width = 24;
      const left = triggerEl.offsetLeft + (triggerEl.offsetWidth - width) / 2;
      setHoverBox((prev) => {
        if (!prev.ready) {
          rafId = window.requestAnimationFrame(() => {
            setHoverBox((curr) =>
              curr.ready && !curr.animated ? { ...curr, animated: true } : curr
            );
          });
          return { left, width, ready: true, animated: false };
        }
        if (prev.left === left && prev.width === width) return prev;
        return { ...prev, left, width };
      });
    };

    updateHoverBox();
    window.addEventListener("resize", updateHoverBox);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateHoverBox);
    };
  }, [highlightedKey]);

  useLayoutEffect(() => {
    let rafId = 0;

    const updateMegaMenu = () => {
      if (!openMenu) {
        prevHeightRef.current = 0;
        setMegaHeight(0);
        return;
      }

      const panelEl = panelRefs.current[openMenu];
      if (!panelEl) return;

      const panelHeight = panelEl.offsetHeight;
      if (prevHeightRef.current === 0) {
        rafId = window.requestAnimationFrame(() => {
          prevHeightRef.current = panelHeight;
          setMegaHeight(panelHeight);
        });
        return;
      }

      prevHeightRef.current = panelHeight;
      setMegaHeight(panelHeight);
    };

    updateMegaMenu();
    const panelEl = openMenu ? panelRefs.current[openMenu] : null;
    const resizeObserver =
      panelEl && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateMegaMenu)
        : null;
    if (panelEl && resizeObserver) resizeObserver.observe(panelEl);
    window.addEventListener("resize", updateMegaMenu);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateMegaMenu);
    };
  }, [openMenu, workouts.length, measurements.length, appearancePrefs]);

  useLayoutEffect(() => {
    if (!openMenu || !window.matchMedia("(width < 640px)").matches) return;
    const panel = panelRefs.current[openMenu];
    if (panel) panel.scrollTop = 0;
  }, [openMenu]);

  function handleNavClick(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    closeMenu();

    if (
      (pathname === "/training" && href.startsWith("/training")) ||
      (pathname === "/settings" && href.startsWith("/settings"))
    ) {
      event.preventDefault();
      window.history.replaceState(null, "", href);
      window.dispatchEvent(new CustomEvent("form:section-sync"));
      return;
    }

    if (href !== pathname) {
      notifyRouteNavigation();
    }
  }

  const [atPageEnd, setAtPageEnd] = useState(false);
  useEffect(() => {
    const main = document.querySelector("main");
    let frame = 0;
    const check = () => {
      frame = 0;
      const page = document.scrollingElement ?? document.documentElement;
      // Some pages scroll an inner pane instead of the document; small scroll boxes don't count.
      const panes = Array.from(main?.querySelectorAll<HTMLElement>("*") ?? []).filter((element) =>
        element.scrollHeight > element.clientHeight + 2 &&
        element.clientHeight > window.innerHeight / 2 &&
        /auto|scroll/.test(getComputedStyle(element).overflowY));
      setAtPageEnd(isAtScrollEnd([page, ...panes]));
    };
    const schedule = () => { frame ||= window.requestAnimationFrame(check); };
    // Content often arrives after navigation, so re-check whenever it changes, not only on scroll.
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    const mutation = new MutationObserver(schedule);
    if (main) mutation.observe(main, { childList: true, subtree: true });
    schedule();
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);
  const lockedWorkoutMenu = pathname === "/" && quickOpen && draftActions.length > 0 && !isMorphingCard;
  // Bottom tab bar: Home, Training, a contextual action tab (the old + button), Workouts, Settings.
  const sectionIcon = (key: string) => key === "dashboard" ? House : key === "training" ? Landmark : key === "workouts" ? Layers : Settings;
  // One spring for every shape in the nav so they read as a single morphing surface.
  const navSpring = prefersReducedMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 857, damping: 57, mass: 0.9 };
  const tabSpring = prefersReducedMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 520, damping: 36 };
  const shakeAction = () => { const nav = document.querySelector(".mobile-tabbar"); if (nav) {nav.classList.remove("workout-action-shake"); void (nav as HTMLElement).offsetWidth; nav.classList.add("workout-action-shake");} };
  const [navContainerW, setNavContainerW] = useState(0);
  useEffect(() => {
    const el = mobileNavRef.current;
    if (!el) return;
    const sync = () => setNavContainerW(el.clientWidth);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const inlineRemoveMorph = isMorphingCard && morphMode === "remove" && Boolean(removeTarget.rowId);
  const tabbarCollapsedW = navContainerW ? Math.min(navContainerW, 280) : 280;
  const tabbarExpandedW = navContainerW || 343;
  const tabbarMorphTransition = prefersReducedMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 460, damping: 36, mass: 0.85 };
  const sheetMorph = isMorphingCard && !inlineRemoveMorph;
  const actionActive = Boolean(mobileSection) || quickOpen || datePickerOpen || deleteModal.open;
  const activeTab = mobileSection ?? (actionActive ? "action" : activeSectionKey);
  const pressSection = (section: NavSection) => {
    if (lockedWorkoutMenu) { shakeAction(); return; }
    setQuickOpen(false);
    if (section.items?.length) setMobileSection(v => v === section.key ? null : section.key);
    else { setMobileSection(null); if (pathname !== "/") router.push("/"); }
  };
  const pressAction = () => {
    if (lockedWorkoutMenu) { shakeAction(); return; }
    if (inlineRemoveMorph) { cancelRemove(); return; }
    if (mobileSection) { setMobileSection(null); return; }
    if (datePickerOpen) { window.dispatchEvent(new Event("form:close-date-picker")); setQuickOpen(true); return; }
    if (deleteModal.open) { window.dispatchEvent(new Event("form:close-history-delete-modal")); return; }
    if (onWorkoutList && !selectedWorkout) { logTodaysWorkout(); return; }
    setQuickOpen(v => !v);
  };
  const ActionIcon = actionActive ? X : QuickIcon;
  const actionLabel = actionActive ? "Close" : quickIconKey === "ellipsis" ? "More" : quickIconKey === "filter" ? "Filter" : "Log";
    // Icon-only tabs: the center action button always sits in the elevated circular bubble above the bar's center notch.
  const tabShell = (key: string, label: string, icon: React.ReactNode, props: React.ButtonHTMLAttributes<HTMLButtonElement> & { [attr: `data-${string}`]: string | undefined }) => {
    const isCenter = key === "action";
    const active = activeTab === key || (isCenter && actionActive);
    return (
      <button key={key} type="button" aria-label={props["aria-label"] ?? label} data-no-press={isCenter ? "true" : undefined} className={`mobile-tab ${active ? "is-active" : ""} ${isCenter ? "is-center" : ""}`} {...props}>
        {isCenter && <span aria-hidden="true" className="mobile-tab-bubble" />}
        <span className="mobile-tab-icon">{icon}</span>
      </button>
    );
  };
  const sectionTab = (section: NavSection) => {
    const Icon = sectionIcon(section.key);
    return tabShell(section.key, section.label, <Icon size={19} strokeWidth={1.35} />, {
      "aria-current": activeSectionKey === section.key ? "page" : undefined,
      "aria-expanded": section.items?.length ? mobileSection === section.key : undefined,
      onClick: () => pressSection(section),
    });
  };
  const actionTab = tabShell("action", actionLabel, (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={actionActive ? "close" : quickIconKey} className="grid place-items-center" initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.55, rotate: -60, filter: "blur(3px)" }} animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }} exit={prefersReducedMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.55, rotate: 60, filter: "blur(3px)" }} transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", visualDuration: 0.24, bounce: 0.05, opacity: { duration: 0.098, ease: "easeOut" }, filter: { duration: 0.098, ease: "easeOut" } }}><ActionIcon size={19} strokeWidth={1.35} /></motion.span>
    </AnimatePresence>
  ), {
    "aria-label": mobileSection ? "Close menu" : settingsAction ? (quickOpen ? "Close menu" : "Open menu") : datePickerOpen ? "Cancel date selection" : deleteModal.open ? "Close delete confirmation" : quickOpen ? "Close action menu" : onWorkoutList && !selectedWorkout ? "Log today's workout" : historyKind && !emptyMeasurement ? "Filter history by month" : "Open action menu",
    "aria-expanded": quickOpen || Boolean(mobileSection),
    "data-date-picker-close": datePickerOpen ? "true" : undefined,
    "data-history-modal-close": deleteModal.open ? "true" : undefined,
    disabled: deleteModal.open && deleteModal.busy,
    onClick: pressAction,
  });
  return (
    <>
    <div ref={mobileNavRef} className="mobile-bottom-nav sm:hidden">
      <div aria-hidden="true" className={`mobile-nav-bottom-scrim ${atPageEnd ? "is-at-end" : ""}`} />
      <button aria-label="Close navigation menu" tabIndex={quickOpen || mobileSection ? 0 : -1} className={`mobile-quick-backdrop ${quickOpen || mobileSection ? "is-open" : ""}`} onClick={() => {if(lockedWorkoutMenu){shakeAction();return;}if(inlineRemoveMorph){cancelRemove();return;}if(historyDeleteTarget){skipClearHistoryRef.current = true;}setQuickOpen(false);setMobileSection(null);}} />
      <PhoneMenu pose={quickOpen && !isMorphingCard ? "open" : "closed"} className={`mobile-quick-menu ${signOutMenu ? "mobile-section-menu mobile-signout-menu" : ""} ${quickOpen && !isMorphingCard ? "is-open" : ""}`} inert={!quickOpen || isMorphingCard}>
              {workoutRecord || measurementRecord ? (measurementRecord ? (measurementRecordState.editing ? ["Change date","Update measurement","Cancel edit"] : ["Edit measurement","Delete measurement","Back"]) : recordEditing ? ["Change date","Update session","Cancel edit"] : ["Edit session","Delete session","Back"]).map(label => (
                <button
                  key={label}
                  type="button"
                  onClick={()=>{
                    const recordEvent = measurementRecord ? "form:measurement-record-action" : "form:workout-record-action";
                    if(label === "Delete" || label === "Delete session" || label === "Delete measurement"){setRecordMorph("delete");return;}
                    if(label === "Change date"){setRecordMorph("date");window.dispatchEvent(new CustomEvent(recordEvent,{detail:label}));return;}
                    setQuickOpen(false);
                    window.dispatchEvent(new CustomEvent(recordEvent,{detail:label}));
                  }}
                >
                  {label === "Change date" ? <CalendarDays size={19}/> : label === "Cancel edit" ? <X size={19}/> : label === "Back" ? <ChevronLeft size={19}/> :label === "Edit session" || label === "Edit measurement" ? <FilePen size={19}/> : label === "Delete session" || label === "Delete measurement" ? <Trash2 size={19}/> : <Check size={19}/>} {label}
                </button>
              )) : <>
        {programEditor ? <><button type="button" onClick={() => { setQuickOpen(false); window.dispatchEvent(new CustomEvent("form:program-add-day")); }}><Plus size={19}/>Add day</button><button type="button" onClick={() => { setQuickOpen(false); window.dispatchEvent(new CustomEvent("form:program-add-exercise")); }}><Plus size={19}/>Add exercise</button><button type="button" onClick={() => { setQuickOpen(false); window.dispatchEvent(new CustomEvent("form:program-save")); }}><Check size={19}/>Save program</button><button type="button" onClick={() => { setQuickOpen(false); router.push("/settings#program"); }}><X size={19}/>Cancel edit</button></> : settingsAction ? <button type="button" className="is-neutral" onClick={() => { setQuickOpen(false); router.push("/program"); }}><Pencil size={19}/><span>Edit program</span></button> : pathname === "/" && draftActions.length ? [...draftActions].sort((a,b) => ["resume","finish","discard"].indexOf(a.action)-["resume","finish","discard"].indexOf(b.action)).map(item => <button key={item.action} type="button" disabled={item.disabled} className={item.action === "discard" ? "!text-negative" : undefined} onClick={() => {document.querySelector<HTMLButtonElement>('#dashboard-workout button[data-workout-action="'+item.action+'"]')?.click();setQuickOpen(false);}}>{item.action === "resume" ? <Play size={19}/> : item.action === "discard" ? <Trash2 size={19}/> : <Check size={19}/>} {item.action === "discard" ? "Discard session" : item.label}</button>) : selectingWorkoutToLog ? <button type="button" onClick={()=>{setQuickOpen(false);if(window.history.length > 1){router.back();}else{window.history.replaceState(null,"","/training?section=workouts");window.dispatchEvent(new CustomEvent("form:section-sync"));}}}><X size={19}/>Cancel</button> : loggingWorkout ? <><button type="button" onClick={()=>{document.querySelector<HTMLFormElement>("[data-workout-log-form]")?.requestSubmit();setQuickOpen(false);}}><Check size={19}/>Save session</button><button type="button" onClick={()=>{setRecordMorph("date");window.dispatchEvent(new CustomEvent("form:workout-record-action",{detail:"Change date"}));}}><CalendarDays size={19}/>Change date</button><button type="button" onClick={()=>{document.querySelector<HTMLButtonElement>("[data-workout-form-cancel] button")?.click();setQuickOpen(false);}}><ChevronLeft size={19}/>Exit log session</button></> : loggingMeasurement ? <><button type="button" onClick={()=>{document.querySelector<HTMLFormElement>("[data-measurement-log-form]")?.requestSubmit();setQuickOpen(false);}}><Check size={19}/>Save measurement</button><button type="button" onClick={()=>{setRecordMorph("date");window.dispatchEvent(new CustomEvent("form:measurement-record-action",{detail:"Change date"}));}}><CalendarDays size={19}/>Change date</button><button type="button" onClick={()=>{document.querySelector<HTMLButtonElement>("[data-measurement-form-cancel] button")?.click();setQuickOpen(false);}}><ChevronLeft size={19}/>Exit log measurement</button></> : detailMatch ? <Link href={`/workouts/${detailMatch[1]}` as Route} onClick={e => {setQuickOpen(false);handleNavClick(e,`/workouts/${detailMatch[1]}`);}}><ArrowUpRight size={19}/>Log this session</Link> : emptyMeasurement ? <Link href="/measurements" onClick={e => {setQuickOpen(false);handleNavClick(e,"/measurements");}}><FilePen size={19}/>Log measurement</Link> : selectedWorkout ? <>
        <Link href={selectedWorkout.editHref as Route} onClick={e=>{setQuickOpen(false);handleNavClick(e,selectedWorkout.editHref);}}><Pencil size={19}/>Edit</Link>
        <Link href={selectedWorkout.viewHref as Route} onClick={e=>{setQuickOpen(false);handleNavClick(e,selectedWorkout.viewHref);}}><Eye size={19}/>View</Link>
        <button type="button" onClick={()=>{setQuickOpen(false);window.dispatchEvent(new CustomEvent("form:delete-history-record",{detail:selectedWorkout.id}));}}><Trash2 size={19}/>Delete</button>
        </> : historyKind ? <>
        {!monthsOpen && <>
        <button type="button" onClick={() => setMonthsOpen(true)}><ListFilter size={19}/><span className="flex-1">Filter by month</span><ChevronRight size={16}/></button>
        {historyKind === "workout"
          ? <Link href="/training?section=workouts&mode=log" onClick={e => {setQuickOpen(false); handleNavClick(e,"/training?section=workouts&mode=log");}}><FilePen size={19}/>Log session</Link>
          : <Link href="/measurements" onClick={e => {setQuickOpen(false); handleNavClick(e,"/measurements");}}><FilePen size={19}/>Log measurement</Link>}
        </>}
        {monthsOpen && <button type="button" onClick={() => setMonthsOpen(false)}><ChevronLeft size={19}/>Filter by month</button>}
        {monthsOpen && [{key:null,label:"All months"},...(currentHistory?.months ?? [])].map(month => <button key={month.key ?? "all"} type="button" aria-pressed={(currentHistory?.activeMonth ?? null) === month.key} onClick={() => {window.dispatchEvent(new CustomEvent("form:select-history-month",{detail:month.key}));setQuickOpen(false);}}><CalendarDays size={19}/><span className="flex-1">{month.label}</span>{(currentHistory?.activeMonth ?? null) === month.key && <Check size={16}/>}</button>)}
        </> : <>
        <Link href="/training?section=workouts&mode=log" onClick={e => {setQuickOpen(false); handleNavClick(e,"/training?section=workouts&mode=log");}}><FilePen size={19}/>Log session</Link>
        <Link href="/measurements" onClick={e => {setQuickOpen(false); handleNavClick(e,"/measurements");}}><FilePen size={19}/>Log measurement</Link>
        </>}
              </>}
      </PhoneMenu>
      {megaSections.map((section) => <PhoneMenu key={section.key} pose={mobileSection === section.key ? "open" : "closed"} className={`mobile-quick-menu mobile-section-menu ${mobileSection === section.key ? "is-open" : ""}`} inert={mobileSection !== section.key}>
        {section.items?.map(item => {const Icon = dropdownIcons[item.icon]; return <Link key={item.href} href={item.href as Route} aria-current={itemCurrent(item.href) ? "page" : undefined} onClick={e => {setMobileSection(null);handleNavClick(e,item.href);}}><Icon size={19}/><span><strong>{item.label}</strong><small>{item.description}</small></span></Link>;})}
        {section.key === "settings" && <button type="button" disabled={signingOut} onClick={requestSignOut}><CircleUserRound size={19}/><span><strong>{signingOut ? "Signing out…" : "Sign out"}</strong><small>End your session on this device</small></span></button>}
      </PhoneMenu>)}
      <PhoneMenu
        pose={sheetMorph ? "open" : "closed"}
        className={`mobile-quick-menu mobile-section-menu mobile-morph-sheet ${sheetMorph ? "is-open" : ""} ${morphMode === "date" ? "mobile-nav-date-content is-picking-date" : "mobile-nav-confirm-content"} ${morphMode === "export" || morphMode === "unit" || morphMode === "days" || morphMode === "toast" ? "mobile-nav-remind-content" : ""} ${morphMode === "unit" || morphMode === "days" ? "mobile-nav-unit-content" : ""} ${morphMode === "toast" ? "mobile-nav-toast-content" : ""}`}
        inert={!sheetMorph}
        {...(morphMode === "date" ? { role: "group", "aria-label": "Choose date" } : morphMode === "delete" ? { role: "group", "aria-label": "Confirm workout deletion" } : { role: "group", "aria-label": morphMode === "signout" ? "Confirm sign out" : morphMode === "export" ? "Export data" : morphMode === "unit" ? "Weight unit" : morphMode === "days" ? "Training days" : morphMode === "toast" ? "Notification" : "Confirm" })}
      >
        {sheetMorph && (
          <div key={morphMode} data-morph-key={morphMode} className="w-full min-w-0">
              {morphMode === "toast" && navToast ? (
                <div className="px-4 py-3 text-left">
                  <div role="status">
                    <p className="text-sm font-semibold text-ink">{navToast.title}</p>
                    {navToast.description && <p className="mt-1 text-xs text-muted">{navToast.description}</p>}
                  </div>
                  <div className="mt-4 flex justify-end">
                    <button type="button" onClick={() => dismissToast(navToast.id)}>Dismiss</button>
                  </div>
                </div>
              ) : morphMode === "remove" ? (
                <div className="px-4 py-3 text-left">
                  <p className="text-sm font-semibold text-ink">{removeTarget.rename ? "Edit day" : removeTarget.title}</p>
                  {removeTarget.rename ? <input aria-label="Day name" defaultValue={removeTarget.title} maxLength={24} className="mt-2 w-full rounded-xl bg-line/40 px-3 py-2 text-base text-ink outline-none" onChange={(event) => window.dispatchEvent(new CustomEvent("form:rename", { detail: event.target.value }))} /> : <p className="mt-1 text-xs text-muted">Remove this exercise from the day?</p>}
                  <div className="mt-4 flex justify-between gap-2">
                    <button type="button" onClick={closeDays}>{removeTarget.rename ? "Done" : "Cancel"}</button>
                    <button type="button" onClick={() => { closeDays(); window.dispatchEvent(new CustomEvent("form:remove-confirm")); }}><span className="text-negative">Delete</span></button>
                  </div>
                </div>
              ) : morphMode === "add" ? (
                <div className="px-4 py-3 text-left">
                  <div className="grid max-h-[50vh] gap-1 overflow-y-auto">
                    {Object.entries(addCatalog.reduce<Record<string, typeof addCatalog>>((groups, item) => { (groups[item.body_part ?? "other"] ??= []).push(item); return groups; }, {})).sort(([x], [y]) => x.localeCompare(y)).map(([part, items]) => <div key={part} className="grid gap-1">
                      <p className="px-1 pt-2 text-xs font-medium uppercase tracking-wider text-muted">{part}</p>
                      {items.map((item) => <button key={item.id} type="button" className="flex items-center !justify-start !bg-transparent !px-1 !text-left !text-sm !text-ink" onClick={() => { closeDays(); window.dispatchEvent(new CustomEvent("form:add-exercise", { detail: item })); }}>{item.name}</button>)}
                    </div>)}
                  </div>
                  <div className="mt-3 flex"><button type="button" className="!bg-line/40 !text-ink" onClick={closeDays}>Cancel</button></div>
                </div>
              ) : morphMode === "days" ? (
                <div className="min-w-0 px-4 py-3 text-left">
                  <p className="text-sm font-semibold text-ink">Training days</p>
                  <p className="mt-1 text-xs text-muted">A weekday belongs to one day; picking it here moves it.</p>
                  <div className="mt-4 grid grid-cols-7 gap-1">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, weekday) => <button key={label} type="button" aria-pressed={pickedDays.includes(weekday)} className={`!min-w-0 !w-full !bg-transparent !px-0 !text-xs ${pickedDays.includes(weekday) ? "!font-semibold !text-ink" : "!font-normal !text-ink/40"}`} onClick={() => toggleDay(weekday)}>{label}</button>)}
                  </div>
                  <div className="mt-3 flex"><button type="button" onClick={closeDays}>Done</button></div>
                </div>
              ) : morphMode === "unit" ? (
                <div className="px-4 py-3 text-left">
                  <p className="text-sm font-semibold text-ink">Weight unit</p>
                  <p className="mt-1 text-xs text-muted">How this exercise's weight is logged.</p>
                  <div className="mt-4 flex justify-between gap-2">
                    <button type="button" aria-pressed={unitCurrent === "kg"} onClick={() => chooseUnit("kg")}>kg</button>
                    <button type="button" aria-pressed={unitCurrent === "plates"} onClick={() => chooseUnit("plates")}>plates</button>
                  </div>
                </div>
              ) : morphMode === "export" ? (
                <div className="px-4 py-3 text-left">
                  <p className="text-sm font-semibold text-ink">Export data</p>
                  <p className="mt-1 text-xs text-muted">Workouts and measurements, as a spreadsheet or a full backup.</p>
                  <div className="mt-4 flex justify-between gap-2">
                    <button type="button" onClick={()=>chooseExport("csv")}>CSV</button>
                    <button type="button" onClick={()=>chooseExport("json")}>JSON</button>
                  </div>
                </div>
              ) : morphMode === "signout" ? (
                <div className="px-4 py-3 text-left">
                  <motion.p className="text-sm font-semibold text-ink" initial={prefersReducedMotion ? false : { opacity: 0, filter: "blur(6px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.21, delay: 0.042, ease: [0.22, 1, 0.36, 1] }}>Sign out?</motion.p>
                  <motion.p className="mt-1 text-xs text-muted" initial={prefersReducedMotion ? false : { opacity: 0, filter: "blur(6px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.21, delay: 0.084, ease: [0.22, 1, 0.36, 1] }}>You will need to sign in again on this device.</motion.p>
                  <div className="mt-4 flex justify-between gap-2">
                    <button type="button" disabled={signingOut} onClick={cancelSignOut}>Cancel</button>
                    <button type="button" disabled={signingOut} onClick={()=>void confirmSignOut()}><span className="text-negative">{signingOut ? "Signing out…" : "Sign out"}</span></button>
                  </div>
                </div>
              ) : morphMode === "delete" ? (
                <div className="px-4 py-3 text-left">
                  <motion.p
                    className="text-sm font-semibold text-ink"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.042, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {historyDeleteTarget?.message ?? (measurementRecord ? "Delete this measurement?" : "Delete this session?")}
                  </motion.p>
                  <motion.p
                    className="mt-1 text-xs text-muted"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.063, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {historyDeleteTarget?.note ?? "This action cannot be undone."}
                  </motion.p>
                  <AnimatePresence initial={false}>
                    {recordDeleteError && (
                      <motion.p
                        className="overflow-hidden text-xs text-negative"
                        role="alert"
                        initial={prefersReducedMotion ? false : { opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: "auto", marginTop: 8 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.168, ease: [0.22, 1, 0.36, 1] }}
                      >
                        Could not delete. Try again.
                      </motion.p>
                    )}
                  </AnimatePresence>
                  <div className="mt-4 flex justify-between gap-2">
                    <motion.button
                      type="button"
                      disabled={recordDeleteBusy}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.07, ease: [0.22, 1, 0.36, 1] }}
                      onClick={()=>{if(historyDeleteTarget){skipClearHistoryRef.current = true;if(!prefersReducedMotion) setSettlingFromDelete(true);setHistoryDeleteTarget(null);setRecordMorph(null);setRecordDeleteError(false);setQuickOpen(false);return;}setRecordMorph(null);setRecordDeleteError(false);setQuickOpen(true);}}
                    >
                      Cancel
                    </motion.button>
                    <motion.button
                      type="button"
                      disabled={recordDeleteBusy}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.084, ease: [0.22, 1, 0.36, 1] }}
                      onClick={()=>{setRecordDeleteBusy(true);setRecordDeleteError(false);if(historyDeleteTarget){window.dispatchEvent(new CustomEvent("form:confirm-history-delete",{detail:historyDeleteTarget.id}));return;}window.dispatchEvent(new CustomEvent(measurementRecord ? "form:measurement-record-action" : "form:workout-record-action",{detail:"Delete"}));}}
                    >
                      <span className="text-negative">{recordDeleteBusy ? historyDeleteTarget?.busyLabel ?? "Deleting…" : historyDeleteTarget?.confirmLabel ?? "Confirm delete"}</span>
                    </motion.button>
                  </div>
                </div>
              ) : (
                <div className="px-3 py-2.5">
                  <motion.div
                    className="mb-2.5 flex items-center justify-center overflow-hidden"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.042, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.p
                        key={format(recordDateMonth, "yyyy-MM")}
                        className="text-center text-sm font-semibold tracking-tight text-ink"
                        initial={prefersReducedMotion || recordDateDirection === "stack" ? false : { opacity: 0, x: recordDateDirection === "next" ? 22 : -22, filter: "blur(3px)" }}
                        animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                        exit={prefersReducedMotion || recordDateDirection === "stack" ? { opacity: 0 } : { opacity: 0, x: recordDateDirection === "next" ? -22 : 22, filter: "blur(3px)" }}
                        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.182, ease: [0.65, 0, 0.35, 1], opacity: { duration: 0.112 }, filter: { duration: 0.112 } }}
                      >
                        {format(recordDateMonth, "MMMM yyyy")}
                      </motion.p>
                    </AnimatePresence>
                  </motion.div>
                  <motion.div
                    className="mobile-date-floating-panel p-0"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.056, ease: [0.22, 1, 0.36, 1] }}
                    onTouchStart={(event) => { recordDateSwipeStart.current = event.touches[0]?.clientX ?? null; }}
                    onTouchEnd={(event) => {
                      const start = recordDateSwipeStart.current;
                      recordDateSwipeStart.current = null;
                      if (start === null) return;
                      const dx = (event.changedTouches[0]?.clientX ?? start) - start;
                      if (Math.abs(dx) < 55) return;
                      if (dx < 0 && !isAfter(startOfToday(), endOfMonth(recordDateMonth))) return;
                      setRecordDateDirection(dx < 0 ? "next" : "previous");
                      setRecordDateMonth((current) => dx < 0 ? addMonths(current, 1) : subMonths(current, 1));
                    }}
                    onTouchCancel={() => { recordDateSwipeStart.current = null; }}
                  >
                    <Calendar
                      month={recordDateMonth}
                      showMarkers={false}
                      selectedDate={recordDatePick}
                      hideHeader
                      monthTransition={recordDateDirection}
                      onDateSelect={setRecordDatePick}
                    />
                  </motion.div>
                  <motion.div
                    className="mt-3 flex gap-2"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.154, delay: 0.077, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      type="button"
                      className="mobile-nav-date-cancel"
                      onClick={() => {
                        setRecordMorph(null);
                        setQuickOpen(true);
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="mobile-nav-date-cancel !bg-purple !text-white"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent("form:set-record-date", { detail: format(recordDatePick, "yyyy-MM-dd") }));
                        setRecordMorph(null);
                        setQuickOpen(true);
                      }}
                    >
                      Save
                    </button>
                  </motion.div>
                </div>
              )}
          </div>
        )}
      </PhoneMenu>
      <motion.nav
        className={`mobile-tabbar ${inlineRemoveMorph ? "is-inline-delete" : ""}`}
        aria-label={inlineRemoveMorph ? "Confirm exercise deletion" : "Mobile navigation"}
        initial={false}
        animate={navContainerW ? {
          width: inlineRemoveMorph ? tabbarExpandedW : tabbarCollapsedW,
          height: inlineRemoveMorph ? 148 : 56,
          borderRadius: inlineRemoveMorph ? 24 : 28,
        } : {
          height: inlineRemoveMorph ? 148 : 56,
          borderRadius: inlineRemoveMorph ? 24 : 28,
        }}
        transition={tabbarMorphTransition}
      >
        <span aria-hidden="true" className="mobile-tabbar-bg"><span className="mobile-tabbar-bg-cut" /></span>
        <div className="mobile-tabbar-row">
          {navSections.slice(0, 2).map(sectionTab)}
          {actionTab}
          {navSections.slice(2).map(sectionTab)}
        </div>
        <div className="mobile-tabbar-clip">
          <AnimatePresence>
            {inlineRemoveMorph && (
              <motion.div
                key="inline-delete"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: prefersReducedMotion ? { duration: 0 } : { duration: 0.2, delay: 0.04, ease: [0.22, 1, 0.36, 1] } }}
                exit={prefersReducedMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 4, transition: { duration: 0.1, ease: "easeOut" } }}
                className="mobile-tabbar-inline-delete mobile-nav-confirm-content"
              >
                <p className="truncate text-sm font-semibold text-ink">{removeTarget.title}</p>
                <p className="mt-1 text-xs text-muted">Remove this exercise from the day?</p>
                <div className="mt-3 flex justify-between gap-2">
                  <button type="button" onClick={cancelRemove}>Cancel</button>
                  <button type="button" onClick={() => { closeDays(); window.dispatchEvent(new CustomEvent("form:remove-confirm")); }}><span className="text-negative">Delete</span></button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.nav>
      {/* One persistent liquid surface: the + button, the action menu, the date picker and the delete
          confirmation are all states of this single shape, so it morphs between them instead of swapping. */}
    </div>
    <div className={`topnav-shell ${scrollHidden && !surfaceOpen ? "is-scroll-hidden" : ""}`} onPointerLeave={(event) => { if (event.pointerType === "mouse" && window.matchMedia("(min-width: 1281px)").matches) scheduleClose(); }}>
      <div
        aria-hidden="true"
        onClick={closeMenu}
        className={`topnav-backdrop ${surfaceOpen ? "is-open" : ""}`}
      />
      <div className={`topnav-surface ${isScrolled ? "is-scrolled" : ""} ${surfaceOpen ? "is-mega-open" : ""}`}>
        <nav className="topnav-bar" aria-label="Main navigation">
          <div className="topnav-left">
            <div
              ref={linksRef}
              className={`topnav-links ${hoverBox.ready ? "has-box" : ""}`}
              onMouseEnter={cancelClose}
            >
              <span
                aria-hidden="true"
                className={`topnav-hover-box ${hoverBox.animated ? "is-animated" : ""}`}
                style={{
                  transform: `translate3d(${hoverBox.left}px, 0, 0)`,
                  width: `${hoverBox.width}px`,
                  opacity: hoverBox.ready ? 1 : 0,
                }}
              />

              {navSections.map((section) => {
                const hasDropdown = Boolean(section.items?.length);
                const isHighlighted = highlightedKey === section.key;
                const isOpen = openMenu === section.key;

                if (hasDropdown) {
                  return (
                    <button
                      key={section.key}
                      ref={(el) => { triggerRefs.current[section.key] = el; }}
                      type="button"
                      aria-current={activeSectionKey === section.key ? "page" : undefined}
                      aria-expanded={isOpen}
                      aria-controls={'topnav-panel-' + section.key}
                      onPointerEnter={(event) => {
                        if (event.pointerType === "mouse" && window.matchMedia("(min-width: 1281px)").matches) activateSection(section);
                      }}
                      onClick={() => {
                        if (isOpen && window.matchMedia("(width < 1281px), (hover: none)").matches) {
                          closeMenu();
                        } else {
                          activateSection(section);
                        }
                      }}
                      className={'topnav-link ' + (isHighlighted ? "is-highlighted" : "")}
                    >
                      {section.label}
                    </button>
                  );
                }

                if (!section.href) return null;
                return (
                  <Link
                    key={section.key}
                    ref={(el) => {
                      triggerRefs.current[section.key] = el;
                    }}
                    href={section.href as Route}
                    aria-current={activeSectionKey === section.key ? "page" : undefined}
                    onPointerEnter={(event) => { if (event.pointerType === "mouse") activateSection(section); }}
                    onFocus={() => activateSection(section)}
                    onClick={(event) => handleNavClick(event, section.href!)}
                    className={`topnav-link ${isHighlighted ? "is-highlighted" : ""}`}
                  >
                    {section.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="topnav-actions">
            
            <Link
              href={nextWorkoutHref as Route}
              onClick={(event) => handleNavClick(event, nextWorkoutHref)}
              className="topnav-action-primary"
            >
              Start workout
            </Link>
          </div>

        </nav>

        <div
          aria-hidden={!openMenu}
          className={`topnav-mega-positioner ${openMenu ? "is-open" : ""}`}
          onMouseEnter={cancelClose}
          onPointerLeave={(event) => { if (event.pointerType === "mouse" && window.matchMedia("(min-width: 1281px)").matches) scheduleClose(); }}
        >
          <div
            className={`topnav-mega-box ${openMenu ? "is-open" : ""}`}
            style={{
              height: `${openMenu ? megaHeight : 0}px`,
            }}
          >
            {megaSections.map((section) => {
              const isActivePanel = openMenu === section.key;
              const isExitingPanel = !isActivePanel && exitingMenu === section.key && slideDir !== 0;
              const enterClass =
                isActivePanel && slideDir !== 0
                  ? slideDir > 0
                    ? "is-enter-right is-switching"
                    : "is-enter-left is-switching"
                  : isExitingPanel
                    ? slideDir > 0
                      ? "is-exiting is-exit-left"
                      : "is-exiting is-exit-right"
                    : "";
              const itemState: MegaItemState = isActivePanel
                ? slideDir === 0 ? "fresh" : slideDir > 0 ? "enter-right" : "enter-left"
                : isExitingPanel
                  ? slideDir > 0 ? "exit-left" : "exit-right"
                  : "hidden";

              return (
                <div
                  key={section.key}
                  id={'topnav-panel-' + section.key}
                  ref={(el) => {
                    panelRefs.current[section.key] = el;
                  }}
                  className={`topnav-mega-panel ${
                    section.columns === 2 ? "is-two-col" : "is-one-col"
                  } ${isActivePanel ? "is-active" : ""} ${enterClass}`}
                >
                  {section.items?.map((item, itemIndex) => {
                    const EntryIcon = dropdownIcons[item.icon];
                    return (
                      <MotionLink
                        key={item.href}
                        href={item.href as Route}
                        initial={false}
                        {...megaItemMotion(itemState, itemIndex, section.items?.length ?? 1, Boolean(prefersReducedMotion))}
                        tabIndex={isActivePanel ? undefined : -1}
                        onClick={(event) => handleNavClick(event, item.href)}
                        aria-current={itemCurrent(item.href) ? "page" : undefined}
                        className="topnav-dropdown-item"
                      >
                        <div className="topnav-dropdown-main">
                          <span className="topnav-dropdown-icon">
                            <EntryIcon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          <div className="topnav-dropdown-copy">
                            <strong>{item.label}</strong>
                            <div className="topnav-dropdown-desc">
                              <span>{item.description}</span>
                            </div>
                          </div>
                        </div>
                        <ul className="topnav-dropdown-points">
                          {(dynamicPoints[item.href] ?? item.points).map((point, index) => (
                            <li key={`${point}-${index}`}>{point}</li>
                          ))}
                        </ul>
                      </MotionLink>
                    );
                  })}
                  {section.key === "settings" && (
                    <button
                      type="button"
                      disabled={signingOut}
                      tabIndex={isActivePanel ? undefined : -1}
                      onClick={requestSignOut}
                      className="topnav-dropdown-item w-full text-left"
                    >
                      <span className="topnav-dropdown-main">
                        <span className="topnav-dropdown-icon">
                          <CircleUserRound className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <span className="topnav-dropdown-copy">
                          <strong>{signingOut ? "Signing out…" : "Sign out"}</strong>
                          <span className="topnav-dropdown-desc">End your session on this device</span>
                        </span>
                      </span>
                    </button>
                  )}
                  {section.key === "workouts" &&
                    [
                      { label: "Log session", href: "/training?section=workouts&mode=log", Icon: ClipboardPlus },
                      { label: "Log measurement", href: "/measurements", Icon: Ruler },
                    ].map(({ label, href, Icon }) => (
                      <Link
                        key={label}
                        href={href as Route}
                        tabIndex={isActivePanel ? undefined : -1}
                        onClick={(event) => handleNavClick(event, href)}
                        className="topnav-dropdown-item min-[1281px]:!hidden"
                      >
                        <span className="topnav-dropdown-main">
                          <span className="topnav-dropdown-icon">
                            <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          <span className="topnav-dropdown-copy">
                            <strong>{label}</strong>
                          </span>
                        </span>
                      </Link>
                    ))}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
    <GlassDialog open={signOutDialog} onOpenChange={setSignOutDialog}>
          <Dialog.Title className="text-lg font-semibold text-ink">Sign out?</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-muted">You will need to sign in again on this device.</Dialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close asChild>
              <button type="button" disabled={signingOut} className="card-btn-secondary min-h-10 rounded-xl px-4 text-sm font-medium disabled:opacity-60">Cancel</button>
            </Dialog.Close>
            <button type="button" disabled={signingOut} onClick={() => void confirmSignOut()} className="min-h-10 rounded-xl border border-negative/40 bg-negative/15 px-4 text-sm font-medium text-negative hover:bg-negative/25 disabled:opacity-60">{signingOut ? "Signing out…" : "Sign out"}</button>
          </div>
        </GlassDialog>
    </>
  );
}
