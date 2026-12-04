import {Plus,LocateFixed,MapPin,Map as MapIcon,Settings,Trash2,Link} from "lucide-react";
import type {Auth,Location,Participant,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button,Field} from "./components";
import type {LibrarySizeProps} from "./LibraryPanel";
import {EntityManager} from "./EntityManager";
import {objectActions} from "./objectActions";

function TokenPortrait({token,auth}:{token:Token;auth:Auth}){
 return <span className="entity-token-portrait" style={{background:token.color}}>{token.image?<Thumbnail auth={auth} url={token.image}/>:Array.from(token.name)[0]?.toUpperCase()}</span>;
}
export function TokenLibrary({tokens,participants,locations,auth,online,busy,currentId,initialId,onSelectionChange,onLocate,onEdit,onMove,onTransfer,onAssign,onRemove,onRecovery,onCreate,onClose,expanded,onExpand}:{
 tokens:Token[];participants:Participant[];locations:Location[];auth:Auth;online:boolean;busy:boolean;currentId?:string|null;initialId?:string|null;onSelectionChange?:(id:string)=>void;
 onLocate:(t:Token)=>void;onEdit:(t:Token)=>void;onMove:(t:Token)=>void;onTransfer:(t:Token)=>void;
 onAssign:(t:Token,owner:string|null)=>Promise<boolean>;onRemove:(t:Token)=>void;onRecovery:(t:Token)=>void;
 onCreate:()=>void;onClose:()=>void;
}&LibrarySizeProps){
 const people=new Map(participants.map(p=>[p.id,p]));
 const maps=new Map(locations.map(l=>[l.id,l.name]));
 const master=auth.role==="master",enabled=online&&!busy;
 const describe=(t:Token)=>{
  const participant=t.owner?people.get(t.owner):undefined;
  const player=t.purpose==="player"||(!t.purpose&&participant?.role==="player");
  const location=t.locationId?maps.get(t.locationId)??"Другая локация":"Не размещён";
  const status=player?(t.owner?(participant?.online?"В сети":"Не в сети"):"Свободен"):"";
  return {participant,player,location,status};
 };
 const ordered=[...tokens].sort((a,b)=>Number(describe(b).player)-Number(describe(a).player));
 return <EntityManager tab="tokens" initialId={initialId} onSelectionChange={onSelectionChange} expanded={expanded} onExpand={onExpand} onClose={onClose}
  create={master?<Button icon={Plus} className="primary wide" disabled={!enabled} onClick={onCreate}>Создать токен</Button>:undefined}
  rows={ordered.map(t=>{const d=describe(t);return {id:t.id,name:t.name,value:t,group:d.player?"Токены игроков":"Объекты мастера",searchText:[d.location,d.status,d.participant?.name??""].join(" "),thumbnail:<TokenPortrait token={t} auth={auth}/>,subtitle:d.location,status:d.status?<small>{d.status}</small>:undefined};})}
  renderPreview={t=><TokenPortrait token={t} auth={auth}/>}
  renderSummary={t=>{const d=describe(t);return <p className="muted">{d.location}{d.status?" · "+d.status:""}{d.participant?" · "+d.participant.name:""}</p>;}}
  renderActions={t=>{
   const a=objectActions(t,auth,currentId,enabled);
   return <>
    <Button className="primary" icon={LocateFixed} disabled={!t.locationId||!maps.has(t.locationId)} onClick={()=>onLocate(t)}>Показать на карте</Button>
    <Button icon={Settings} disabled={!a.edit} onClick={()=>onEdit(t)}>Настройки токена</Button>
    <Button icon={MapPin} disabled={!a.move} onClick={()=>onMove(t)}>{t.locationId===currentId&&!!currentId?"Переместить":"Разместить на текущей карте"}</Button>
    {master&&<>
     <Button icon={MapIcon} disabled={!a.transfer} onClick={()=>onTransfer(t)}>В другую локацию</Button>
     <Field label="Кто управляет токеном"><select value={t.owner??""} disabled={!a.assign} onChange={e=>void onAssign(t,e.target.value||null)}>
      <option value={auth.participantId}>Только мастер (NPC и объекты)</option>
      <option value="">Не назначен</option>
      {participants.filter(p=>p.role==="player").map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
     </select></Field>
     {t.purpose==="player"&&t.owner&&<Button icon={Link} disabled={!a.assign} onClick={()=>onRecovery(t)}>Восстановить доступ игрока</Button>}
     <Button icon={Trash2} danger disabled={!a.remove} onClick={()=>onRemove(t)}>Удалить токен</Button>
    </>}
   </>;
  }}
  footnote="Выбор токена в списке не перемещает его и не меняет активную сцену."
 />;
}
