import { useEffect, useRef, useState } from "react";
import { Input } from "./input";
type Suggestion = string | number | null | undefined;
export function FilterSearch({name,label,initial="",load}: {name:string;label:string;initial?:string;load:(query:string)=>Promise<Suggestion[]>}) {
  const [query,setQuery] = useState(initial);
  const [options,setOptions] = useState<string[]>([]);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState(false);
  const loader = useRef(load); loader.current=load;
  useEffect(()=>{
    let active = true;
    setLoading(true);setError(false);setOptions([]);
    const timer=window.setTimeout(()=>{
      loader.current(query.trim()).then(values=>{
        if(active){ const term=query.trim().toLocaleLowerCase().replace(/^#/,""); setOptions([...new Set(values.filter(v=>v!=null&&String(v).trim()&&v!=="—").map(String))].filter(v=>v.toLocaleLowerCase().includes(term)).sort((a,b)=>a.localeCompare(b,"pt",{numeric:true})).slice(0,40)); }
      }).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)});
    },180);
    return ()=>{active=false;clearTimeout(timer)};
  },[query]);
  return <div className="space-y-2"><Input name={name} aria-label={label} placeholder="Digite para buscar" value={query} onChange={e=>setQuery(e.target.value)} autoComplete="off"/>
    <div role="group" aria-label={"Opções de "+label} className="max-h-40 overflow-y-auto rounded-md border p-1">
      {options.map(v=><button key={v} type="button" onClick={()=>setQuery(v)} aria-pressed={v===query} className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent aria-pressed:bg-accent">{v}</button>)}
      {!options.length && <p className="p-2 text-xs text-muted-foreground">{loading?"Buscando…":error?"Não foi possível buscar opções. Você ainda pode aplicar a busca.":"Nenhuma opção encontrada."}</p>}
    </div></div>;
}
export function FilterSelect({name,label,initial="",allLabel="Todos",allValue="",options}: {name:string;label:string;initial?:string;allLabel?:string;allValue?:string;options:{value:string;label:string}[]}) {
  const [search,setSearch]=useState("");
  const [value,setValue]=useState(initial);
  return <div className="space-y-2"><Input aria-label={"Buscar "+label} placeholder="Digite para buscar" value={search} onChange={e=>setSearch(e.target.value)}/><input type="hidden" name={name} value={value}/>
    <div role="group" aria-label={"Opções de "+label} className="max-h-40 overflow-y-auto rounded-md border p-1">
      {[{value:allValue,label:allLabel},...options.filter(o=>o.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))].map(o=><button type="button" key={o.value} onClick={()=>setValue(o.value)} aria-pressed={o.value===value} className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent aria-pressed:bg-accent">{o.label}</button>)}
    </div></div>;
}
