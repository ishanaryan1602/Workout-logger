"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Ruler, Scale, BicepsFlexed, ChevronDown, Eye, Pencil, Trash2 } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { HistoryTimeline } from "@/components/history-timeline";
import { deleteMeasurement, listMeasurements } from "@/features/measurements/repository";
import type { MeasurementRecord } from "@/types";

function paired(left: number | undefined, right: number | undefined, unit: string) {
  return left == null && right == null ? undefined : `${left ?? "—"}/${right ?? "—"} ${unit}`;
}

function summarizeMeasurement(item: MeasurementRecord) {
  return [
    item.bodyWeightKg != null ? `Body weight ${item.bodyWeightKg} kg` : undefined,
    item.waistCm != null ? `Waist ${item.waistCm} cm` : undefined,
    item.chestCm != null ? `Chest ${item.chestCm} cm` : undefined,
    item.shouldersCm != null ? `Shoulders ${item.shouldersCm} cm` : undefined,
    paired(item.leftArmCm, item.rightArmCm, "cm")
      ? `Arms ${paired(item.leftArmCm, item.rightArmCm, "cm")}`
      : undefined,
    paired(item.leftThighCm, item.rightThighCm, "cm")
      ? `Thighs ${paired(item.leftThighCm, item.rightThighCm, "cm")}`
      : undefined,
  ]
    .filter((value): value is string => Boolean(value))
    .join("  ·  ");
}

export function MeasurementHistory({ refreshKey = 0, onViewCalendar }: { refreshKey?: number; onViewCalendar: () => void }) {
  const getDate = useCallback((item: MeasurementRecord) => item.measuredAt, []);
  const getSummary = useCallback((item: MeasurementRecord) => summarizeMeasurement(item), []);
  const getViewHref = useCallback(
    (item: MeasurementRecord) => `/measurements?view=${encodeURIComponent(item.id)}`,
    []
  );
  const getAction = useCallback(
    (item: MeasurementRecord) => ({
      label: "Edit",
      href: `/measurements?date=${item.measuredAt.slice(0, 10)}`,
    }),
    []
  );

  return (<><ResponsiveMeasurements refreshKey={refreshKey}/><div className="rd-original-measurement-history contents">
    <HistoryTimeline<MeasurementRecord>
      title="Measurement history"
      onViewCalendar={onViewCalendar}
      ctaLabel="Log measurement"
      ctaHref="/measurements"
      emptyTitle="No measurements yet"
      emptyMessage="Log your first measurement to start tracking your progress."
      emptyDesktopMessage="No measurements yet. Your saved check-ins will appear here."
      loadItems={listMeasurements}
      deleteItem={deleteMeasurement}
      deleteConfirmMessage="Delete this measurement?"
      monthNavAriaLabel="History months"
      itemIcon="measurement"
      refreshKey={refreshKey}
      getDate={getDate}
      getSummary={getSummary}
      getAction={getAction}
      getViewHref={getViewHref}
    /></div></>
  );
}

const metrics = [["bodyWeightKg","Weight","kg"],["waistCm","Waist","cm"],["leftArmCm","Left arm","cm"],["chestCm","Chest","cm"],["shouldersCm","Shoulders","cm"],["rightArmCm","Right arm","cm"],["leftThighCm","Left thigh","cm"],["rightThighCm","Right thigh","cm"]] as const;
function ResponsiveMeasurements({refreshKey}:{refreshKey:number}){
 const [rows,setRows]=useState<MeasurementRecord[]>([]),[tab,setTab]=useState("Overview"),[days,setDays]=useState(30),[metric,setMetric]=useState<(typeof metrics)[number][0]>("bodyWeightKg"),[expanded,setExpanded]=useState<string|null>(null),[target,setTarget]=useState<string|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{listMeasurements().then(items=>setRows([...items].sort((a,b)=>Date.parse(b.measuredAt)-Date.parse(a.measuredAt)))).catch(()=>setError("Unable to load measurements."))},[refreshKey]);
 const recent=rows.filter(r=>Date.parse(r.measuredAt)>=Date.now()-days*86400000);
 const points=recent.filter(r=>r[metric]!=null).reverse();const vals=points.map(r=>Number(r[metric]));const low=Math.min(...vals)-.5,high=Math.max(...vals)+.5;const coords=vals.map((v,i)=>[20+i*280/Math.max(1,vals.length-1),12+100*(high-v)/(high-low)]);
 return <div className="rd-measure-history hidden"><div className="rd-filter">{["Overview","Records"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>{tab==="Overview"&&<><div className="rd-heading"><div><h2>Progress</h2><p>Latest vs. earlier records</p></div><select value={days} onChange={e=>setDays(Number(e.target.value))}>{[30,90,365].map(d=><option key={d} value={d}>{d} Days</option>)}</select></div><div className="rd-measure-stats">{metrics.slice(0,4).map(([k,l,u],i)=>{const values=recent.filter(r=>r[k]!=null);const latest=values[0]?.[k],first=values[values.length-1]?.[k];const delta=latest!=null&&first!=null&&values.length>1?latest-first:null;const Icon=i===0?Scale:i===2?BicepsFlexed:Ruler;return <div className="rd-card" key={k}><Icon size={18}/><small>{l}</small><strong>{latest??"—"} {latest!=null?u:""}</strong><span>{delta===null?"—":(delta>0?"+":"")+delta.toFixed(1)+" "+u}</span></div>})}</div><div className="rd-card"><div className="rd-heading"><div><h2>{metrics.find(m=>m[0]===metric)?.[1]} Trend</h2><p>Last {days} days</p></div><select value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}>{metrics.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div>{vals.length?<svg viewBox="0 0 320 130" width="100%" aria-label="Measurement trend" role="img">{[12,37,62,87,112].map(y=><line key={y} x1="20" x2="300" y1={y} y2={y} stroke="currentColor" opacity=".15" strokeDasharray="3 3"/>)}<polyline points={coords.map(p=>p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2"/>{coords.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill="currentColor"/>)}</svg>:<p>No measurements in this period.</p>}</div></>}<div className="rd-heading"><h2>All Measurements</h2><small>Newest first</small></div>{rows.map(r=><div className="rd-card rd-measure-record" key={r.id}><button className="rd-measure-record-head" aria-expanded={expanded===r.id} onClick={()=>setExpanded(expanded===r.id?null:r.id)}><Ruler size={22}/><strong>{new Date(r.measuredAt.slice(0,10)+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}</strong><ChevronDown size={18}/></button>{expanded===r.id&&<><div className="rd-measure-record-grid">{metrics.map(([k,l,u])=><div key={k}><small>{l}</small><strong>{r[k]??"—"} {r[k]!=null?u:""}</strong></div>)}</div><div className="rd-measure-record-actions"><Link href={"/measurements?view="+encodeURIComponent(r.id)}><Eye size={16}/>View</Link><Link href={"/measurements?date="+r.measuredAt.slice(0,10)}><Pencil size={16}/>Edit</Link><button onClick={()=>setTarget(r.id)}><Trash2 size={16}/>Delete</button></div></>}</div>)}{error&&<p role="alert">{error}</p>}<Dialog.Root open={target!==null} onOpenChange={o=>{if(!o&&!busy)setTarget(null)}}><Dialog.Portal><Dialog.Overlay className="rd-detail-overlay"/><Dialog.Content className="rd-detail-dialog rd-measure-delete"><div className="rd-delete-icon"><Trash2/></div><Dialog.Title>Delete this measurement?</Dialog.Title><Dialog.Description>This will permanently remove the measurement and its data. This action cannot be undone.</Dialog.Description><div className="rd-sheet-buttons"><button disabled={busy} onClick={()=>setTarget(null)}>Cancel</button><button disabled={busy} onClick={async()=>{if(!target)return;setBusy(true);try{await deleteMeasurement(target);setRows(r=>r.filter(x=>x.id!==target));setTarget(null)}catch{setError("Unable to delete measurement.")}finally{setBusy(false)}}}>Delete</button></div>{error&&<p role="alert">{error}</p>}</Dialog.Content></Dialog.Portal></Dialog.Root></div>
}
