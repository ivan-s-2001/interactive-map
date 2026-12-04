import {Link,LocateFixed,UserPlus,UserMinus} from "lucide-react";
import type {State,Token,Auth,Participant} from "../../shared/model";
import {ownedPlayerTokens,playerParticipation} from "../../shared/permissions";
import {Button,Field,Panel} from "./components";
import {Thumbnail} from "../map/Thumbnail";
import {useConfirmation} from "./confirmation";
import {useState} from "react";
const labels={unassigned:"Без токена",unplaced:"Не размещён",waiting:"Ожидает сцену",observer:"Наблюдает",active:"В сцене"};
type Props={state:State|null;auth:Auth;enabled:boolean;onClose:()=>void;onInvite:()=>void;onRecovery:(p:Participant)=>void;onRevoke:(p:Participant)=>void;onLocate:(t:Token)=>void;onAssign:(t:Token,owner:string|null)=>Promise<boolean>};
export function ParticipantPanel({state,auth,enabled,onClose,onInvite,onRecovery,onRevoke,onLocate,onAssign}:Props){
 const {confirm}=useConfirmation();
 const master=auth.role==="master",people=state?.participants.filter(p=>p.role!=="screen")??[];
 const [selected,setSelected]=useState<string|null>(null),[saving,setSaving]=useState(false);
 const person=people.find(p=>p.id===selected),tokens=state&&person?ownedPlayerTokens(state.tokens,person.id):[];
 const free=state?.tokens.filter(t=>t.purpose==="player"&&!t.owner)??[];
 const assign=async(t:Token,owner:string|null)=>{if(!enabled||saving)return;setSaving(true);try{await onAssign(t,owner);}finally{setSaving(false);}};
 return <Panel title="Участники" anchor={{x:4,y:44}} onClose={onClose}>
  {people.map(p=>{
   const own=state?ownedPlayerTokens(state.tokens,p.id):[],t=own[0];
   return <div key={p.id} className="participant-row">
    <button type="button" className="participant-item" aria-expanded={master&&p.role==="player"?selected===p.id:undefined} disabled={!master||p.role!=="player"} onClick={()=>setSelected(selected===p.id?null:p.id)}>
     <span className="entity-token-portrait" style={{background:t?.color??"var(--line)"}}>{t?.image?<Thumbnail auth={auth} url={t.image}/>:Array.from(p.name)[0]?.toUpperCase()}</span>
     <span className="participant-copy"><strong>{p.name}{p.id===auth.participantId?" (вы)":""}</strong><small>{p.role==="master"?"Мастер":master&&state?labels[playerParticipation(state,p.id)]:"Игрок"}{master&&own.length?" · "+own.map(t=>t.name).join(", "):""}</small></span>
     <span className="participant-connection"><span className={"status-dot "+(p.online?"online":"offline")}/><small>{p.online?"В сети":"Не в сети"}</small></span>
    </button>
    {master&&p.role==="player"&&person?.id===p.id&&<div className="participant-actions">
     {tokens.map(t=><div key={t.id} className="participant-token"><div><strong>{t.name}</strong><small>{state?.locations.find(l=>l.id===t.locationId)?.name??"Не размещён"}</small></div><Button icon={LocateFixed} aria-label={"Найти "+t.name} disabled={!t.locationId} onClick={()=>{onLocate(t);onClose();}}/><Button disabled={!enabled||saving} onClick={async()=>{if(await confirm({title:"Освободить токен?",message:"«"+t.name+"» останется на карте, но игрок потеряет управление.",accept:"Освободить"}))void assign(t,null);}}>Освободить</Button></div>)}
     {free.length>0&&<Field label="Назначить свободный токен"><select value="" disabled={!enabled||saving} onChange={e=>{const t=free.find(t=>t.id===e.target.value);if(t)void assign(t,p.id);}}><option value="">Выбрать токен</option>{free.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
     <Button icon={Link} className="wide" disabled={!enabled||saving} onClick={()=>onRecovery(p)}>Восстановить доступ</Button>
     <Button danger icon={UserMinus} className="wide" disabled={!enabled||saving} onClick={()=>onRevoke(p)}>Отозвать доступ</Button>
    </div>}
   </div>;
  })}
  {master&&<Button icon={UserPlus} className="wide" disabled={!enabled} onClick={onInvite}>Пригласить игроков</Button>}
 </Panel>;
}
