"use client";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";

const fonts=[
  {id:"poppins",label:"Poppins",family:'"Poppins", ui-sans-serif, sans-serif'},
  {id:"inter",label:"Inter",family:'"Inter", ui-sans-serif, sans-serif'},
  {id:"roboto",label:"Roboto",family:'"Roboto", ui-sans-serif, sans-serif'},
] as const;
type FontId=typeof fonts[number]["id"];
const modes=["light","dark","system"] as const;
type Mode=typeof modes[number];

function applyMode(mode:Mode){const light=mode==="light"||(mode==="system"&&window.matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.classList.toggle("light",light);document.documentElement.style.colorScheme=light?"light":"dark"}

export function ThemeSettings(){
  const [mode,setMode]=useState<Mode>("light");
  const [font,setFont]=useState<FontId>("poppins");
  const [hydrated,setHydrated]=useState(false);
  useEffect(()=>{const savedMode=localStorage.getItem("form-mode");const nextMode=modes.includes(savedMode as Mode)?savedMode as Mode:"light";const savedFont=localStorage.getItem("form-font");const nextFont=fonts.some((option)=>option.id===savedFont)?savedFont as FontId:"poppins";setMode(nextMode);setFont(nextFont);applyMode(nextMode);localStorage.setItem("form-accent","emerald");document.documentElement.dataset.accent="emerald";document.documentElement.dataset.font=nextFont;setHydrated(true);if(nextMode==="system"){const media=window.matchMedia("(prefers-color-scheme: light)");const sync=()=>applyMode("system");media.addEventListener("change",sync);return()=>media.removeEventListener("change",sync)}},[]);
  function chooseMode(next:Mode){setMode(next);localStorage.setItem("form-mode",next);applyMode(next)}
  function chooseFont(id:FontId){setFont(id);document.documentElement.dataset.font=id;localStorage.setItem("form-font",id)}
  // With Automatic on, the selected preview follows what the system resolved to.
  const shown:Exclude<Mode,"system">=mode!=="system"?mode:hydrated&&document.documentElement.classList.contains("light")?"light":"dark";
  const heading="mb-3 mt-8 px-5 text-xs font-medium text-ink first:mt-0";
  return <div className={`max-w-xl transition-opacity ${hydrated?"opacity-100":"pointer-events-none opacity-0"}`}>
    <h3 className={heading}>Appearance</h3>
    <div className="flat-card frost-card rounded-[1.5rem] px-5 pb-1.5 pt-5">
      <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-2">
        {(["light","dark"] as const).map((option)=>{const on=shown===option;const light=option==="light";return <button type="button" role="radio" aria-checked={on} key={option} onClick={()=>chooseMode(option)} className="flex flex-col items-center gap-2">
          {/* Miniature of the dashboard in this mode, like the iOS Display & Brightness previews. */}
          <span aria-hidden="true" className={`relative flex h-40 w-20 flex-col gap-[3px] overflow-hidden rounded-[14px] border-[2.5px] px-[5px] pt-[5px] ${light?"border-zinc-200 bg-white":"border-zinc-700 bg-black"}`}>
            <span className={`mx-auto mb-[3px] block h-[5px] w-5 rounded-full ${light?"bg-zinc-900":"bg-zinc-800"}`}/>
            <span className="flex items-center gap-[3px]">
              <span className="block h-[9px] w-[9px] rounded-full bg-purple/20"/>
              <span className={`block h-[3px] w-7 rounded-full ${light?"bg-zinc-800":"bg-zinc-200"}`}/>
            </span>
            <span className={`flex h-[18px] items-center justify-between rounded-[5px] px-[4px] ${light?"bg-zinc-100":"bg-zinc-900"}`}>
              <span className={`block h-[3px] w-7 rounded-full ${light?"bg-zinc-400":"bg-zinc-600"}`}/>
              <span className={`block h-[6px] w-[11px] rounded-full ${light?"bg-zinc-300":"bg-zinc-700"}`}/>
            </span>
            <span className={`flex h-[26px] flex-col justify-center gap-[3px] rounded-[5px] px-[4px] ${light?"bg-zinc-100":"bg-zinc-900"}`}>
              <span className="block h-[2px] w-3 rounded-full bg-purple"/>
              <span className={`block h-[3px] w-6 rounded-full ${light?"bg-zinc-700":"bg-zinc-300"}`}/>
              <span className={`block h-[2px] w-9 rounded-full ${light?"bg-zinc-300":"bg-zinc-700"}`}/>
            </span>
            <span className={`flex flex-1 flex-col gap-[3px] rounded-t-[5px] px-[4px] pt-[4px] ${light?"bg-zinc-100":"bg-zinc-900"}`}>
              <span className={`block h-[3px] w-8 rounded-full ${light?"bg-zinc-700":"bg-zinc-300"}`}/>
              <span className={`block h-[2px] w-10 rounded-full ${light?"bg-zinc-300":"bg-zinc-700"}`}/>
            </span>
            <span className={`absolute inset-x-[5px] bottom-[5px] flex h-[11px] items-center justify-between rounded-full px-[3px] ${light?"bg-white shadow-[0_1px_3px_rgb(0_0_0/.15)]":"bg-zinc-800"}`}>
              <span className={`block h-[6px] w-4 rounded-full ${light?"bg-zinc-200":"bg-zinc-700"}`}/>
              <span className="block h-[4px] w-[4px] rounded-full bg-purple"/>
            </span>
          </span>
          <span className="text-xs capitalize text-ink">{option}</span>
          <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] ${on?"border-purple bg-purple text-white":"border-muted/55"}`}>{on&&<Check className="h-3 w-3" strokeWidth={3}/>}</span>
        </button>;})}
      </div>
      <label className="mt-5 flex items-center justify-between gap-4 border-t border-line/55 py-3.5">
        <span className="text-xs text-ink">Automatic</span>
        <span className="relative inline-flex h-6 w-11 shrink-0">
          <input type="checkbox" role="switch" checked={mode==="system"} onChange={(event)=>chooseMode(event.target.checked?"system":shown)} className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"/>
          <span aria-hidden="true" className="pointer-events-none relative h-6 w-11 rounded-full border border-line bg-muted/20 after:absolute after:left-0.5 after:top-0.5 after:h-[18px] after:w-[18px] after:rounded-full after:bg-ink/75 after:content-[''] peer-checked:border-transparent peer-checked:bg-purple peer-checked:after:translate-x-5 peer-checked:after:bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-purple motion-safe:transition-colors motion-safe:after:transition-transform"/>
        </span>
      </label>
    </div>
    <h3 className={heading}>Font</h3>
    <ul className="flat-card frost-card overflow-hidden rounded-[1.5rem] py-1.5">
      {fonts.map((option)=><li key={option.id}><button type="button" aria-pressed={font===option.id} onClick={()=>chooseFont(option.id)} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left">
        <span className="text-xs text-ink" style={{fontFamily:option.family}}>{option.label}</span>
        <Check aria-hidden="true" strokeWidth={2} className={`h-4 w-4 shrink-0 text-purple ${font===option.id?"opacity-100":"opacity-0"}`}/>
      </button></li>)}
    </ul>
  </div>;
}
