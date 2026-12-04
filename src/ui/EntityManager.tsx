import {useRef,useState,type ReactNode} from "react";
import {Check,Search,X} from "lucide-react";
import {Button} from "./components";
import {LibraryPanel,type LibraryTab,type LibrarySizeProps} from "./LibraryPanel";

export type EntityRow<T>={id:string;name:string;value:T;searchText?:string;group?:string;thumbnail:ReactNode;subtitle?:ReactNode;status?:ReactNode};
export function EntityManager<T>({tab,rows,initialId,onSelectionChange,create,onClose,expanded,onExpand,renderPreview,renderSummary,renderActions,footnote}:{
 tab:LibraryTab;rows:EntityRow<T>[];initialId?:string|null;onSelectionChange?:(id:string)=>void;create?:ReactNode;onClose:()=>void;
 renderPreview:(value:T)=>ReactNode;renderSummary:(value:T)=>ReactNode;
 renderActions:(value:T,searching:boolean)=>ReactNode;footnote?:ReactNode;
}&LibrarySizeProps){
 const [query,setQuery]=useState(""),[selectedId,setSelectedId]=useState<string|null>(initialId??null);
 const detailRef=useRef<HTMLElement>(null);
 const term=query.trim().toLocaleLowerCase();
 const visible=rows.filter(r=>[r.name,r.searchText??""].some(s=>s.toLocaleLowerCase().includes(term)));
 const selected=visible.find(r=>r.id===selectedId)??visible.find(r=>r.id===initialId)??visible[0];
 const groups=Array.from(new Set(visible.map(r=>r.group??"")));
 const locations=tab==="locations";
 return <LibraryPanel tab={tab} expanded={expanded} onExpand={onExpand} onClose={onClose} footer={create}>
  <div className="entity-search"><Search size={18} aria-hidden/><input aria-label={locations?"Поиск локаций":"Поиск токенов"} placeholder={locations?"Найти локацию":"Найти токен"} value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<Button icon={X} aria-label="Очистить поиск" onClick={()=>setQuery("")}/>}</div>
  <div className="entity-manager">
   <div className="entity-manager-list" aria-label={locations?"Список локаций":"Список токенов"}>
    {groups.map(group=><section className="entity-manager-group" key={group}>
     {group&&<h3>{group}</h3>}
     {visible.filter(r=>(r.group??"")===group).map(r=><button type="button" className="entity-manager-item" key={r.id} aria-pressed={selected?.id===r.id} onClick={()=>{
      setSelectedId(r.id);onSelectionChange?.(r.id);
      if(window.matchMedia("(max-width: 700px)").matches)requestAnimationFrame(()=>detailRef.current?.scrollIntoView({block:"nearest"}));
     }}>
      <span className="entity-manager-thumb">{r.thumbnail}</span>
      <span className="entity-manager-item-text"><strong>{r.name}</strong>{r.subtitle&&<small>{r.subtitle}</small>}{r.status&&<span className="entity-manager-status">{r.status}</span>}</span>
      {selected?.id===r.id&&<Check size={18} aria-hidden/>}
     </button>)}
    </section>)}
    {!visible.length&&<p className="muted">{term?"Ничего не найдено.":locations?"Загрузите первую карту.":"Токенов пока нет."}</p>}
   </div>
   {selected&&<section className="entity-manager-detail" ref={detailRef} aria-label={"Управление: "+selected.name}>
    <div className="entity-manager-preview">{renderPreview(selected.value)}</div>
    <h3>{selected.name}</h3>
    <div className="entity-manager-summary">{renderSummary(selected.value)}</div>
    <div className="entity-manager-actions">{renderActions(selected.value,!!term)}</div>
   </section>}
  </div>
  {footnote&&<p className="panel-footnote">{footnote}</p>}
 </LibraryPanel>;
}
