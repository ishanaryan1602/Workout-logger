"use client";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { SyncStatus } from "@/components/sync-status";
import { usePageTrail } from "@/lib/page-trail";
import { useRouter } from "next/navigation";
export function Button({children,className,type="button",variant="primary",...props}:{children:React.ReactNode;className?:string;type?:"button"|"submit";variant?:"primary"|"outline"|"ghost"}&React.ButtonHTMLAttributes<HTMLButtonElement>){return <button type={type} className={cn("inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple",variant==="primary"&&"card-btn",variant==="outline"&&"card-btn-secondary",variant==="ghost"&&"text-muted hover:bg-panel/45 hover:text-ink",className)} {...props}>{children}</button>}
export function CancelButton({ fallbackHref, disabled }: { fallbackHref: Route; disabled?: boolean }) {
  const router = useRouter();

  return (
    <Button variant="outline" disabled={disabled} className="h-10 shrink-0 py-0 disabled:opacity-60"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.replace(fallbackHref);
      }}>
      Back
    </Button>
  );
}

export function Input(props:React.InputHTMLAttributes<HTMLInputElement>){return <input {...props} className={cn("frost-subcard w-full rounded-xl px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/60 focus:border-purple focus:ring-2 focus:ring-purple/15",props.className)}/>}
export function Textarea(props:React.TextareaHTMLAttributes<HTMLTextAreaElement>){return <textarea {...props} className={cn("frost-subcard w-full rounded-xl px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/60 focus:border-purple focus:ring-2 focus:ring-purple/15",props.className)}/>}
export function Card({children,className,id}:{children:React.ReactNode;className?:string;id?:string}) { return <section id={id} className={cn("frost-card relative overflow-hidden rounded-[1.5rem] p-6 transition duration-300 ease-out hover:border-purple/50",className)}>{children}</section> }
export function Badge({children,tone="neutral",className}:{children:React.ReactNode;tone?:"neutral"|"positive"|"caution"|"negative";className?:string}) { return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium backdrop-blur-md",tone==="positive"&&"border border-positive/25 bg-positive/12 text-positive",tone==="caution"&&"border border-caution/25 bg-caution/12 text-caution",tone==="negative"&&"border border-negative/25 bg-negative/12 text-negative",tone==="neutral"&&"frost-pill text-muted",className)}>{children}</span> }
export function PageHeading({children,className,as:Component="h1"}:{children:React.ReactNode;className?:string;as?:"h1"|"h2"}) { return <Component className={cn("text-4xl font-semibold tracking-[-.04em] sm:text-5xl min-[1281px]:text-7xl min-[1281px]:tracking-[-.05em]",className)}>{children}</Component> }
export function PageDescription({children,className}:{children:React.ReactNode;className?:string}) { return <p className={cn("max-w-2xl text-sm leading-6 text-muted min-[1281px]:text-base min-[1281px]:leading-7",className)}>{children}</p> }
export function PageHeader({eyebrow: _eyebrow,title,description,actions,breadcrumbs,compact=false,showMobileTitle=false,className,status}:{eyebrow?:string;title:React.ReactNode;description?:React.ReactNode;actions?:React.ReactNode;breadcrumbs?:React.ReactNode;compact?:boolean;showMobileTitle?:boolean;className?:string;status?:React.ReactNode}) { return <header className={cn(compact?"mb-2":"mb-8 min-[1281px]:mb-14","max-w-none enter",!actions&&!showMobileTitle&&"max-sm:sr-only",showMobileTitle&&"max-sm:mb-4",!breadcrumbs&&"pt-2 min-[1281px]:pt-8",className)}>{breadcrumbs}<div><div className="flex items-center justify-between gap-3"><PageHeading className={showMobileTitle ? "max-sm:ml-[5px] max-sm:text-2xl" : "max-sm:sr-only"}>{title}</PageHeading>{status}</div>{(description||actions)&&<div className={cn("mt-2 flex w-full items-center justify-between gap-4 max-sm:flex-col max-sm:items-start max-sm:gap-3 min-[1281px]:gap-5", !actions && "max-sm:mt-0")}>{description&&<PageDescription className="max-sm:sr-only">{description}</PageDescription>}{actions&&<div className="shrink-0">{actions}</div>}</div>}</div></header> }
export function HeroSplit({left,right,className}:{left:React.ReactNode;right:React.ReactNode;className?:string}){return <section className={cn("relative overflow-visible rounded-[2rem] bg-transparent px-0 pb-4 pt-0 min-[1281px]:pb-6",className)}><div className="hero-split-grid relative grid gap-10 min-[1281px]:grid-cols-[1.1fr_.9fr] min-[1281px]:items-end">{left}{right}</div></section>}
export function StatCard({label,icon,iconTone="purple",value,valueClassName,meta}:{label:string;icon:React.ReactNode;iconTone?:"positive"|"purple"|"caution";value:React.ReactNode;valueClassName?:string;meta:React.ReactNode}){return <div className="frost-card rounded-[1.5rem] p-5"><div className="flex items-center gap-2 text-sm text-muted"><span className={cn("inline-flex h-7 w-7 items-center justify-center rounded-lg",iconTone==="positive"&&"bg-positive/15 text-positive",iconTone==="purple"&&"bg-purple/15 text-purple",iconTone==="caution"&&"bg-caution/15 text-caution")}>{icon}</span>{label}</div><p className={cn("mt-4 text-3xl font-medium tracking-tight",valueClassName)}>{value}</p><p className="mt-2 text-sm text-muted">{meta}</p></div>}

export function MobilePageHeader({title,backHref="/",backLabel="Dashboard",hideStatus=false,parent}:{title:string;backHref?:string;backLabel?:string;hideStatus?:boolean;parent?:string}) {
 const router = useRouter();
 const previous = usePageTrail(title);
 // Coming from a sibling section of the same page, name the page itself ("Training"), not that section.
 const sibling = parent && previous && previous.href.split(/[?#]/)[0] === window.location.pathname;
 const from = sibling ? { href: window.location.pathname, title: parent } : previous ?? { href: backHref, title: backLabel };
 function goBack() {
   const url = new URL(from.href, window.location.origin);
   if (url.pathname !== window.location.pathname) { router.push(from.href as Route); return; }
   // Another section of this page: the page re-reads the URL instead of navigating.
   window.history.replaceState(null, "", from.href);
   window.dispatchEvent(new Event("form:section-sync"));
 }
 const [mode,setMode] = useState<"top"|"hidden"|"shown">("top");
 useEffect(() => {
   let last = Math.max(0,window.scrollY);
   let source: EventTarget | null = null;
   const scroll = (event: Event) => {
     if (!window.matchMedia("(width < 640px)").matches) return;
     const target = event.target;
     const y = Math.max(0,target instanceof HTMLElement && target !== document.documentElement && target !== document.body ? target.scrollTop : window.scrollY);
     if (source !== target) { source = target; last = y; if (y <= 8) setMode("top"); return; }
     if (y <= 8) { setMode("top"); last = y; return; }
     if (Math.abs(y-last) < 8) return;
     setMode(y > last ? "hidden" : "shown");
     last = y;
   };
   window.addEventListener("scroll",scroll,{capture:true,passive:true});
   return () => window.removeEventListener("scroll",scroll,true);
 },[title]);
 return <div className="mobile-page-header-slot mb-5 h-11 shrink-0 sm:hidden">
 <header data-scroll-mode={mode} className="mobile-page-header flex items-center justify-between gap-3">
 <div className="min-w-0">
<button type="button" aria-label={`Back to ${from.title}`} onClick={goBack} className="relative block max-w-full truncate text-left text-xs text-muted after:absolute after:-inset-2">{from.title}</button>
<h1 className="truncate text-base font-semibold text-ink">{title}</h1>
</div>
{!hideStatus && <SyncStatus />}
 </header></div>;
}

/** Mobile weekday + date heading shared by record view, edit and log pages. */
export function RecordDateHeading({ date }: { date: Date }) {
  return (
    <>
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{format(date, "EEEE")}</p>
      <h2 className="mt-0.5 truncate text-[1.375rem] font-semibold leading-tight tracking-tight text-ink">
        <time dateTime={format(date, "yyyy-MM-dd")}>{format(date, "d MMMM yyyy")}</time>
      </h2>
    </>
  );
}
