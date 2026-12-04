import { useRef, useState } from "react";
import { Check, ChevronUp, ChevronDown, Map as MapIcon, Monitor, Search, Settings, Trash2, Upload, Users, X } from "lucide-react";
import type {Auth,Location,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button} from "./components";
import {LibraryPanel,type LibrarySizeProps} from "./LibraryPanel";
export function orderedLocations(locations:Location[]){
  return [...locations].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
}
export function moveLocation(locations:Location[],id:string,direction:-1|1){
  const next=orderedLocations(locations),i=next.findIndex(l=>l.id===id),j=i+direction;
  if(i<0||j<0||j>=next.length)return null;
  [next[i],next[j]]=[next[j],next[i]];
  return next.map(l=>({id:l.id,version:l.version}));
}
export function LocationLibrary({auth,locations,tokens,currentId,activeSceneId,onActivate,broadcastId,online,busy,onOpen,onEdit,onTransfer,onReorder,onRemove,onUpload,onClose,expanded,onExpand}:{
 auth:Auth;locations:Location[];tokens:Token[];currentId?:string|null;broadcastId?:string|null;
 activeSceneId?:string|null;onActivate:(l:Location)=>void;
 online:boolean;busy:boolean;onOpen:(l:Location)=>void;onEdit:(l:Location)=>void;onTransfer:(l:Location)=>void;
 onReorder:(locations:{id:string;version:number}[])=>Promise<unknown>;onRemove:(l:Location)=>void;onUpload:(f:File)=>void;onClose:()=>void;
}&LibrarySizeProps){
 const [query,setQuery]=useState(""),[selectedId,setSelectedId]=useState<string|null>(currentId??null),[reordering,setReordering]=useState(false);
 const detailRef=useRef<HTMLElement>(null);
 const sorted=orderedLocations(locations),term=query.trim().toLocaleLowerCase();
 const visible=sorted.filter(l=>l.name.toLocaleLowerCase().includes(term));
 const selected=visible.find(l=>l.id===selectedId)??visible.find(l=>l.id===currentId)??visible[0];
 const selectedTokens=selected?tokens.filter(t=>t.locationId===selected.id):[];
 const selectedPlayers=selectedTokens.filter(t=>t.purpose==="player");
 const selectedIndex=selected?sorted.findIndex(l=>l.id===selected.id):-1;
 const deleteReason=selectedTokens.length?"Сначала перенесите токены.":selected&&selected.id===activeSceneId?"Сначала закройте активную сцену.":selected&&selected.id===broadcastId?"Сначала остановите показ.":"";
 const locked=busy||!online||reordering;
 const master=auth.role==="master";
 const reorder=async(l:Location,d:-1|1)=>{
  const items=moveLocation(locations,l.id,d);if(!items||locked)return;
  setReordering(true);try{await onReorder(items);}finally{setReordering(false);}
 };
 return <LibraryPanel tab="locations" expanded={expanded} onExpand={onExpand} onClose={onClose} footer={master?<label className="button primary wide upload-button"><Upload size={18}/>{busy?"Загружаем…":"Загрузить карту"}<input type="file" accept="image/*" disabled={locked} onChange={e=>{const f=e.target.files?.[0];if(f)onUpload(f);e.target.value="";}}/></label>:undefined}>
  {sorted.length>5&&<div className="location-search"><Search size={18} aria-hidden/><input aria-label="Поиск локаций" placeholder="Найти локацию" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<Button icon={X} aria-label="Очистить поиск" onClick={()=>setQuery("")}/>}</div>}
  <div className="location-manager">
   <div className="location-manager-list" aria-label="Список локаций">
    {visible.map(l=>{
     const here=tokens.filter(t=>t.locationId===l.id),players=here.filter(t=>t.purpose==="player");
     return <button type="button" className="location-manager-item" key={l.id} aria-pressed={selected?.id===l.id} onClick={()=>{
       setSelectedId(l.id);
       if(window.matchMedia("(max-width: 700px)").matches)detailRef.current?.scrollIntoView({block:"nearest",behavior:"auto"});
     }}>
      <Thumbnail auth={auth} url={l.thumbnail}/>
      <span className="location-manager-item-text"><strong>{l.name}</strong>
       <small>{players.length} игроков · {here.length-players.length} объектов</small>
       <span className="location-manager-status">{l.id===activeSceneId&&<small>Открыта игрокам</small>}{l.id===currentId&&<small>На карте мастера</small>}{l.id===broadcastId&&<small><Monitor size={14}/> На общем экране</small>}</span>
      </span>
      {selected?.id===l.id&&<Check size={18} aria-hidden/>}
     </button>;
    })}
    {!sorted.length&&<p className="muted">Загрузите первую карту.</p>}
    {!!term&&!visible.length&&<p className="muted">Ничего не найдено.</p>}
   </div>
   {selected&&<section className="location-manager-detail" ref={detailRef} aria-label={"Управление: "+selected.name}>
    <div className="location-manager-preview"><Thumbnail auth={auth} url={selected.thumbnail}/></div>
    <h3>{selected.name}</h3>
    <p className="muted">{selectedPlayers.length?selectedPlayers.map(t=>t.name).join(", "):"Нет токенов игроков"}</p>
    <div className="location-manager-actions">
     <Button icon={MapIcon} className="primary" onClick={()=>onOpen(selected)}>Открыть карту</Button>
     {master&&<>
      <Button disabled={locked||selected.id===activeSceneId} onClick={()=>onActivate(selected)}>{selected.id===activeSceneId?"Открыта игрокам":"Открыть игрокам"}</Button>
      <Button icon={Settings} disabled={locked} onClick={()=>onEdit(selected)}>Настройки локации</Button>
      <Button icon={Users} disabled={locked} onClick={()=>onTransfer(selected)}>Переместить сюда игроков</Button>
      <div className="location-reorder" role="group" aria-label="Порядок локации">
       <Button icon={ChevronUp} disabled={locked||selectedIndex===0||!!term} onClick={()=>void reorder(selected,-1)}>Выше</Button>
       <Button icon={ChevronDown} disabled={locked||selectedIndex===sorted.length-1||!!term} onClick={()=>void reorder(selected,1)}>Ниже</Button>
      </div>
      {!!term&&<small>Очистите поиск, чтобы изменить порядок.</small>}
      <Button icon={Trash2} danger disabled={locked||!!deleteReason} onClick={()=>onRemove(selected)}>Удалить локацию</Button>
      {deleteReason&&<small>{deleteReason}</small>}
     </>}
    </div>
   </section>}
  </div>
  <p className="panel-footnote">Просмотр другой карты не меняет общий экран и положение токенов.</p>
 </LibraryPanel>;
}
