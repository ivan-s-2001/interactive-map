import {Map,MapPin,Settings,LocateFixed,Trash2,Link} from "lucide-react";
import type {Auth,State,Token,Mark} from "../../shared/model";
import type {Point} from "../map/camera";
import type {TokenAnchor} from "./tokenContextLayout";
import {Button,Field,Panel} from "./components";
import {availableOwners,isToken,objectActions} from "./objectActions";

export function ObjectContext({selection,auth,state,currentId,online,anchor,tokenAnchor,onClose,onSelect,onLocate,onEdit,onMove,onTransfer,onAssign,onRemove,onRecovery}:{
 selection:(Token|Mark)[];auth:Auth;state:State|null;currentId?:string|null;online:boolean;
 anchor:Point|null;tokenAnchor:TokenAnchor|null;onClose:()=>void;onSelect:(obj:Token|Mark)=>void;
 onLocate:(token:Token)=>void;onEdit:(obj:Token|Mark)=>void;onMove:(obj:Token|Mark)=>void;
 onTransfer:(token:Token)=>void;onAssign:(token:Token,owner:string|null)=>Promise<boolean>;onRemove:(obj:Token|Mark)=>void;onRecovery:(token:Token)=>void;
}){
 const selected=selection.length===1?selection[0]:null;
 const actions=selected?objectActions(selected,auth,currentId,online):null;
 const title=selected?(isToken(selected)?selected.name:selected.kind==="note"?selected.text??"Пометка":"Рисунок"):"Выберите объект";
 return <Panel title={title} kind="popover" className="object-context" anchor={anchor} tokenAnchor={selected&&isToken(selected)&&selected.locationId===currentId?tokenAnchor:null} onClose={onClose}>
 {selection.length>1?selection.map(obj=><Button key={obj.id} className="wide" onClick={()=>onSelect(obj)}>
  {isToken(obj)?obj.name:obj.text??"Рисунок"}
 </Button>):selected&&actions&&<div className="context-actions">
  {actions.locate&&isToken(selected)&&<Button icon={LocateFixed} onClick={()=>onLocate(selected)}>Показать на карте</Button>}
  {actions.move&&<Button className="primary" icon={MapPin} onClick={()=>onMove(selected)}>
   {isToken(selected)&&selected.locationId!==currentId?"Разместить на этой карте":"Переместить"}
  </Button>}
  {actions.edit&&<Button icon={Settings} onClick={()=>onEdit(selected)}>{isToken(selected)?"Изменить оформление":"Изменить"}</Button>}
  {actions.transfer&&isToken(selected)&&<Button icon={Map} onClick={()=>onTransfer(selected)}>В другую локацию</Button>}
  {isToken(selected)&&auth.role==="master"&&<details className="token-more" key={selected.id}><summary>Управление токеном</summary>
   <Field label="Кто управляет токеном">
    <select value={selected.owner??""} disabled={!actions.assign} onChange={async e=>{
      const owner=e.target.value||null;if(await onAssign(selected,owner))onClose();
    }}>
     <option value={auth.participantId}>Только мастер (NPC и объекты)</option>
     <option value="">Не назначен</option>
     {availableOwners(state).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
   </Field>
   {selected.purpose==="player"&&selected.owner&&<Button icon={Link} disabled={!actions.assign} onClick={()=>onRecovery(selected)}>Восстановить доступ игрока</Button>}
   <Button danger icon={Trash2} disabled={!actions.remove} onClick={()=>onRemove(selected)}>Удалить токен</Button>
  </details>}
  {!isToken(selected)&&actions.remove&&<Button danger icon={Trash2} onClick={()=>onRemove(selected)}>Удалить</Button>}
  {!actions.edit&&!actions.move&&!actions.locate&&!actions.transfer&&auth.role!=="master"&&
    <p className="muted">{isToken(selected)?selected.owner===auth.participantId?"Ваш токен":"Токен другого участника":selected.owner===auth.participantId?"Ваша пометка":"Пометка другого участника"}</p>}
 </div>}
 </Panel>;
}
