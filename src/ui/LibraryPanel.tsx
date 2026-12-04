import type {ReactNode} from "react";
import {Map,Users} from "lucide-react";
import {Button,Panel} from "./components";
export type LibraryTab="locations"|"tokens";
export function LibraryPanel({tab,onSwitch,onClose,footer,children}:{tab:LibraryTab;onSwitch?:(tab:LibraryTab)=>void;onClose:()=>void;footer?:ReactNode;children:ReactNode}){
 return <Panel kind="library" title={onSwitch?"Библиотека":tab==="tokens"?"Токены":"Локации"} onClose={onClose} footer={footer}>
  {onSwitch&&<div className="library-tabs" role="group" aria-label="Раздел библиотеки">
   <Button icon={Map} active={tab==="locations"} onClick={()=>onSwitch("locations")}>Локации</Button>
   <Button icon={Users} active={tab==="tokens"} onClick={()=>onSwitch("tokens")}>Токены</Button>
  </div>}
  {children}
 </Panel>;
}
