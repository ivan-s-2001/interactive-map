import {locationDeleteReason} from "../../shared/permissions";
import { useState } from "react";
import { ChevronUp, ChevronDown, Map as MapIcon, Monitor, Settings, Trash2, Upload, Users } from "lucide-react";
import type {Auth,Location,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button} from "./components";
import type {LibrarySizeProps} from "./LibraryPanel";
import {EntityManager} from "./EntityManager";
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
 const [reordering,setReordering]=useState(false);
 const sorted=orderedLocations(locations),locked=busy||!online||reordering,master=auth.role==="master";
 const reorder=async(l:Location,d:-1|1)=>{
  const items=moveLocation(locations,l.id,d);if(!items||locked)return;
  setReordering(true);try{await onReorder(items);}finally{setReordering(false);}
 };
 return <EntityManager tab="locations" expanded={expanded} onExpand={onExpand} onClose={onClose} initialId={currentId}
  create={master?<label className="button primary wide upload-button"><Upload size={18}/>{busy?"Загружаем…":"Загрузить карту"}<input type="file" accept="image/*" disabled={locked} onChange={e=>{const f=e.target.files?.[0];if(f)onUpload(f);e.target.value="";}}/></label>:undefined}
  rows={sorted.map(l=>{
   const here=tokens.filter(t=>t.locationId===l.id),players=here.filter(t=>t.purpose==="player");
   return {id:l.id,name:l.name,value:l,thumbnail:<Thumbnail auth={auth} url={l.thumbnail}/>,
    subtitle:players.length+" игровых токенов · "+(here.length-players.length)+" объектов",
    status:<>{l.id===activeSceneId&&<small>Открыта игрокам</small>}{l.id===currentId&&<small>На карте мастера</small>}{l.id===broadcastId&&<small><Monitor size={14}/> На общем экране</small>}</>};
  })}
  renderPreview={l=><Thumbnail auth={auth} url={l.thumbnail}/>}
  renderSummary={l=>{const players=tokens.filter(t=>t.locationId===l.id&&t.purpose==="player");return <p className="muted">{players.length?players.map(t=>t.name).join(", "):"Нет токенов игроков"}</p>;}}
  renderActions={(l,searching)=>{
   const here=tokens.filter(t=>t.locationId===l.id),i=sorted.findIndex(x=>x.id===l.id);
   const deleteReason=locationDeleteReason({tokens,activeSceneId,broadcast:{locationId:broadcastId??null,camera:{x:0,y:0,zoom:1}}},l.id);
   return <><Button icon={MapIcon} className="primary" onClick={()=>onOpen(l)}>Открыть карту</Button>
    {master&&<>
     <Button disabled={locked||l.id===activeSceneId} onClick={()=>onActivate(l)}>{l.id===activeSceneId?"Открыта игрокам":"Открыть игрокам"}</Button>
     <Button icon={Settings} disabled={locked} onClick={()=>onEdit(l)}>Настройки локации</Button>
     <Button icon={Users} disabled={locked} onClick={()=>onTransfer(l)}>Переместить сюда игроков</Button>
     <div className="location-reorder" role="group" aria-label="Порядок локации">
      <Button icon={ChevronUp} disabled={locked||i===0||searching} onClick={()=>void reorder(l,-1)}>Выше</Button>
      <Button icon={ChevronDown} disabled={locked||i===sorted.length-1||searching} onClick={()=>void reorder(l,1)}>Ниже</Button>
     </div>
     {searching&&<small>Очистите поиск, чтобы изменить порядок.</small>}
     <Button icon={Trash2} danger disabled={locked||!!deleteReason} onClick={()=>onRemove(l)}>Удалить локацию</Button>
     {deleteReason&&<small>{deleteReason}</small>}
    </>}</>;
  }}
  footnote="Просмотр другой карты не меняет общий экран и положение токенов."
 />;
}
