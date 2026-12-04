import {useState} from "react";
import {Map,Users,MousePointer2,Pencil,LocateFixed,Undo2,Redo2,LayoutGrid,ChevronUp,ChevronDown} from "lucide-react";
import type {Auth,Location,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button} from "./components";
import "./workspaceChrome.css";

export type ResourcePanel="locations"|"tokens"|"screen";
export function workspaceResources(master:boolean):ResourcePanel[]{
  return master?["locations","tokens"]:[];
}
type Props={
  master:boolean;panel:string;viewing:boolean;canDraw:boolean;
  hasOwn:boolean;ownPlaced:boolean;canUndo:boolean;canRedo:boolean;
  auth:Auth;locations:Location[];tokens:Token[];currentId?:string;
  onLocation:(location:Location)=>void;onToken:(token:Token)=>void;
  onPanel:(id:ResourcePanel)=>void;onView:()=>void;onDraw:()=>void;
  onFind:()=>void;onUndo:()=>void;onRedo:()=>void;
};
type Tab="locations"|"tokens";
const tabs=[{id:"locations",icon:Map,label:"Локации"},{id:"tokens",icon:Users,label:"Токены"}] as const;
export function WorkspaceChrome(p:Props){
  const [tab,setTab]=useState<Tab>("locations");
  const [expanded,setExpanded]=useState(()=>!matchMedia("(pointer: coarse)").matches);
  return <>
    {p.canDraw&&<nav className="obr-tools" aria-label="Инструменты карты">
      <Button icon={MousePointer2} active={p.viewing&&!p.panel} aria-label="Просмотр и выделение" onClick={p.onView}/>
      <Button icon={Pencil} aria-label="Разметка" onClick={p.onDraw}/>
      <span className="obr-separator" aria-hidden/>
      <Button icon={Undo2} aria-label="Отменить разметку" disabled={!p.canUndo} onClick={p.onUndo}/>
      <Button icon={Redo2} aria-label="Повторить разметку" disabled={!p.canRedo} onClick={p.onRedo}/>
    </nav>}
    {p.master?<section className="obr-dock" aria-label="Ресурсы комнаты">
      {expanded&&<div className="obr-assets" aria-label={tab==="locations"?"Локации":"Токены"}>
        {tab==="locations"?p.locations.map(l=><button type="button" className="obr-asset" key={l.id} aria-label={l.name} title={l.name} data-current={l.id===p.currentId} onClick={()=>p.onLocation(l)}><span className="obr-asset-image"><Thumbnail url={l.thumbnail} auth={p.auth}/></span><span>{l.name}</span></button>):
          p.tokens.map(t=><button type="button" className="obr-asset" key={t.id} title={t.name} aria-label={t.name} onClick={()=>p.onToken(t)}><span className="obr-asset-image obr-token-image" style={{background:t.color}}>{t.image?<Thumbnail url={t.image} auth={p.auth}/>:t.name.charAt(0).toUpperCase()}</span><span>{t.name}</span></button>)}
        {(tab==="locations"?p.locations.length:p.tokens.length)===0&&<span className="obr-empty">Нет ресурсов</span>}
      </div>}
      <nav className="obr-dock-bar" aria-label="Разделы ресурсов">
        {tabs.map(t=><Button key={t.id} icon={t.icon} active={tab===t.id} aria-label={t.label} onClick={()=>{setTab(t.id);setExpanded(true);}}/>)}
        <span className="obr-dock-spacer"/>
        <Button icon={expanded?ChevronDown:ChevronUp} aria-expanded={expanded} aria-label={expanded?"Свернуть Dock":"Развернуть Dock"} onClick={()=>setExpanded(v=>!v)}/>
        <Button icon={LayoutGrid} aria-label="Менеджер ресурсов" aria-expanded={p.panel==="locations"||p.panel==="tokens"} onClick={()=>p.onPanel(tab)}/>
      </nav>
    </section>:<nav className="obr-player-actions" aria-label="Мой токен"><Button icon={LocateFixed} disabled={!p.hasOwn} aria-label={p.ownPlaced?"Найти себя":"Мой токен"} onClick={p.onFind}/></nav>}
  </>;
}
