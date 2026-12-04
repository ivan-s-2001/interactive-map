import { useState } from "react";
import { Check, ChevronUp, ChevronDown, Ellipsis, Monitor, Search, Settings, Trash2, Upload, Users, X } from "lucide-react";
import type {Auth,Location,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button} from "./components";
import {LibraryPanel,type LibraryTab,type LibrarySizeProps} from "./LibraryPanel";
export function orderedLocations(locations:Location[]){
  return [...locations].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
}
export function moveLocation(locations:Location[],id:string,direction:-1|1){
  const next=orderedLocations(locations),i=next.findIndex(l=>l.id===id),j=i+direction;
  if(i<0||j<0||j>=next.length)return null;
  [next[i],next[j]]=[next[j],next[i]];
  return next.map(l=>({id:l.id,version:l.version}));
}
export function LocationLibrary({auth,locations,tokens,currentId,activeSceneId,onActivate,broadcastId,online,busy,onOpen,onEdit,onTransfer,onReorder,onRemove,onUpload,onClose,onSwitch,expanded,onExpand}:{
 auth:Auth;locations:Location[];tokens:Token[];currentId?:string|null;broadcastId?:string|null;
 activeSceneId?:string|null;onActivate:(l:Location)=>void;
 online:boolean;busy:boolean;onOpen:(l:Location)=>void;onEdit:(l:Location)=>void;onTransfer:(l:Location)=>void;
 onReorder:(locations:{id:string;version:number}[])=>Promise<unknown>;onRemove:(l:Location)=>void;onUpload:(f:File)=>void;onClose:()=>void;onSwitch?:(tab:LibraryTab)=>void;
}&LibrarySizeProps){
 const [query,setQuery]=useState(""),[menu,setMenu]=useState<string|null>(null),[reordering,setReordering]=useState(false);
 const sorted=orderedLocations(locations),term=query.trim().toLocaleLowerCase();
 const locked=busy||!online||reordering;
 const master=auth.role==="master";
 const reorder=async(l:Location,d:-1|1)=>{
  const items=moveLocation(locations,l.id,d);if(!items||locked)return;
  setReordering(true);try{await onReorder(items);}finally{setReordering(false);}
 };
 return <LibraryPanel tab="locations" expanded={expanded} onExpand={onExpand} onSwitch={master?onSwitch:undefined} onClose={onClose} footer={master?<label className="button primary wide upload-button"><Upload size={18}/>{busy?"Загружаем…":"Загрузить карту"}<input type="file" accept="image/*" disabled={locked} onChange={e=>{const f=e.target.files?.[0];if(f)onUpload(f);e.target.value="";}}/></label>:undefined}>
  {sorted.length>5&&<div className="location-search"><Search size={18} aria-hidden/><input aria-label="Поиск локаций" placeholder="Найти локацию" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<Button icon={X} aria-label="Очистить поиск" onClick={()=>setQuery("")}/>}</div>}
  <div className="panel-list">
   {sorted.filter(l=>l.name.toLocaleLowerCase().includes(term)).map(l=>{
    const i=sorted.findIndex(x=>x.id===l.id),here=tokens.filter(t=>t.locationId===l.id);
    const players=here.filter(t=>t.purpose==="player"),broadcast=broadcastId===l.id;
    const canDelete=!here.length&&!broadcast&&l.id!==activeSceneId;
    return <article className={"location-card "+(l.id===currentId?"selected":"")} key={l.id}>
     <div className="location-card-row">
      <button type="button" className="location-open" onClick={()=>onOpen(l)} aria-current={l.id===currentId?"true":undefined}>
       <Thumbnail auth={auth} url={l.thumbnail}/><span><strong>{l.name}</strong>
       <small>{players.length?"Токенов игроков: "+players.length:"Нет токенов игроков"}{here.length>players.length?" · Объектов: "+(here.length-players.length):""}</small>
       {broadcast&&<small className="location-live"><Monitor size={14}/> На общем экране</small>}</span>
       {l.id===currentId&&<Check size={18} aria-hidden/>}
      </button>
      {master&&<Button icon={Ellipsis} aria-label={"Действия: "+l.name} aria-expanded={menu===l.id} onClick={()=>setMenu(menu===l.id?null:l.id)}/>}
     </div>
     {master&&menu===l.id&&<div className="location-menu">
      <Button disabled={locked||l.id===activeSceneId} onClick={()=>onActivate(l)}>{l.id===activeSceneId?"Сцена открыта":"Открыть игрокам"}</Button>
      {players.length>0&&<p className="muted">{players.map(t=>t.name).join(", ")}</p>}
      <Button icon={Users} disabled={locked} onClick={()=>onTransfer(l)}>Переместить сюда игроков</Button>
      <Button icon={Settings} disabled={locked} onClick={()=>onEdit(l)}>Настройки локации</Button>
      <div className="location-reorder">
       <Button icon={ChevronUp} disabled={locked||i===0||!!term} onClick={()=>void reorder(l,-1)}>Выше</Button>
       <Button icon={ChevronDown} disabled={locked||i===sorted.length-1||!!term} onClick={()=>void reorder(l,1)}>Ниже</Button>
      </div>
      {!!term&&<small>Очистите поиск, чтобы изменить порядок.</small>}
      <Button icon={Trash2} danger disabled={locked||!canDelete} onClick={()=>onRemove(l)}>Удалить локацию</Button>
      {!canDelete&&<small>{here.length?"Сначала перенесите токены.":"Сначала остановите показ."}</small>}
     </div>}
    </article>;
   })}
   {!sorted.length&&<p className="muted">Загрузите первую карту.</p>}
   {!!term&&!sorted.some(l=>l.name.toLocaleLowerCase().includes(term))&&<p className="muted">Ничего не найдено.</p>}
  </div>
  <p className="panel-footnote">Просмотр другой карты не меняет общий экран и положение токенов.</p>
 </LibraryPanel>;
}
