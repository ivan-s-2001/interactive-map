import {Map,Users,Monitor,MousePointer2,Pencil,LocateFixed,Undo2,Redo2} from "lucide-react";
import {Button} from "./components";
import "./workspaceChrome.css";

export type ResourcePanel="locations"|"tokens"|"screen";
export function workspaceResources(master:boolean):ResourcePanel[]{
  return master?["locations","tokens","screen"]:[];
}
type Props={
  master:boolean;panel:string;viewing:boolean;canDraw:boolean;
  hasOwn:boolean;ownPlaced:boolean;canUndo:boolean;canRedo:boolean;
  onPanel:(id:ResourcePanel)=>void;onView:()=>void;onDraw:()=>void;
  onFind:()=>void;onUndo:()=>void;onRedo:()=>void;
};
const resources={
  locations:{icon:Map,label:"Локации"},
  tokens:{icon:Users,label:"Токены"},
  screen:{icon:Monitor,label:"Общий экран"},
};
export function WorkspaceChrome(p:Props){
  return <>
    <nav className="obr-tools" aria-label="Инструменты карты">
      <Button icon={MousePointer2} active={p.viewing&&!p.panel} aria-label="Просмотр и выделение" onClick={p.onView}/>
      <Button icon={Pencil} aria-label="Разметка" disabled={!p.canDraw} onClick={p.onDraw}/>
      <span className="obr-separator" aria-hidden/>
      <Button icon={Undo2} aria-label="Отменить разметку" disabled={!p.canUndo} onClick={p.onUndo}/>
      <Button icon={Redo2} aria-label="Повторить разметку" disabled={!p.canRedo} onClick={p.onRedo}/>
    </nav>
    <nav className="obr-dock" aria-label={p.master?"Ресурсы комнаты":"Мой токен"}>
      {workspaceResources(p.master).map(id=><Button key={id} icon={resources[id].icon} active={p.panel===id} aria-expanded={p.panel===id} onClick={()=>p.onPanel(id)}>{resources[id].label}</Button>)}
      {!p.master&&<Button icon={LocateFixed} disabled={!p.hasOwn} onClick={p.onFind}>{p.ownPlaced?"Найти себя":"Мой токен"}</Button>}
    </nav>
  </>;
}
