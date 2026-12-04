import {FolderOpen,Map as MapIcon,Users,Ellipsis} from "lucide-react";
import type {Auth,Location,Token} from "../../shared/model";
import {Thumbnail} from "../map/MapCanvas";
import {Button} from "./components";
import type {LibraryTab} from "./LibraryPanel";

export type QuickDockSection=LibraryTab;
export function QuickDock({disabled=false,auth,section,locations,tokens,currentId,activeSceneId,selectedTokenId,onSection,onManage,onLocation,onToken,onExtras,extrasOpen}:{
 onExtras:()=>void;extrasOpen:boolean;disabled?:boolean;auth:Auth;section:QuickDockSection|null;locations:Location[];tokens:Token[];
 currentId?:string|null;activeSceneId?:string|null;selectedTokenId?:string;
 onSection:(section:QuickDockSection|null)=>void;onManage:(section:QuickDockSection)=>void;
 onLocation:(location:Location)=>void;onToken:(token:Token)=>void;
}){
 const toggle=(next:QuickDockSection)=>onSection(section===next?null:next);
 return <nav className="workspace-sections" data-expanded={section!==null} aria-label="Быстрый доступ мастера">
  <div className="quick-dock-tabs">
   <Button className="mobile-dock-extras" disabled={disabled} icon={Ellipsis} aria-label="Дополнительно" active={extrasOpen} onClick={onExtras}/>
   <Button disabled={disabled} icon={MapIcon} active={section==="locations"} aria-expanded={section==="locations"} onClick={()=>toggle("locations")}>Локации</Button>
   <Button disabled={disabled} icon={Users} active={section==="tokens"} aria-expanded={section==="tokens"} onClick={()=>toggle("tokens")}>Токены</Button>
  </div>
  {section&&<div className="quick-dock-body">
   <div className="quick-dock-scroll" aria-label={section==="locations"?"Созданные локации":"Созданные токены"} tabIndex={0}>
    {section==="locations"?locations.map(l=><button type="button" disabled={disabled} className="quick-dock-item" key={l.id} aria-current={l.id===currentId?"true":undefined} aria-label={l.name+(l.id===activeSceneId?", открыта игрокам":"")} title={l.name} onClick={()=>onLocation(l)}>
     <span className="quick-dock-thumb"><Thumbnail auth={auth} url={l.thumbnail}/>{l.id===activeSceneId&&<span className="quick-dock-live" aria-hidden="true"/>}</span>
     <span className="quick-dock-label">{l.name}</span>
    </button>):tokens.map(t=><button type="button" disabled={disabled} className="quick-dock-item" key={t.id} aria-pressed={t.id===selectedTokenId} title={t.name} onClick={()=>onToken(t)}>
     <span className="quick-dock-thumb quick-dock-token" style={{background:t.color}}>{t.image?<Thumbnail auth={auth} url={t.image}/>:Array.from(t.name)[0]?.toUpperCase()}</span>
     <span className="quick-dock-label">{t.name}</span>
    </button>)}
    {!(section==="locations"?locations.length:tokens.length)&&<span className="quick-dock-empty">{section==="locations"?"Нет локаций":"Нет токенов"}</span>}
   </div>
   <Button disabled={disabled} icon={FolderOpen} className="quick-dock-manage" aria-label={section==="locations"?"Открыть управление локациями":"Открыть управление токенами"} onClick={()=>onManage(section)}>Открыть</Button>
  </div>}
 </nav>;
}
