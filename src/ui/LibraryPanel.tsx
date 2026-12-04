import type {ReactNode} from "react";
import {ChevronUp,ChevronDown} from "lucide-react";
import {Button,Panel} from "./components";
export type LibraryTab="locations"|"tokens";
export type LibrarySizeProps={expanded:boolean;onExpand:()=>void};
export function LibraryPanel({tab,onSwitch,onClose,footer,children,expanded,onExpand}:{tab:LibraryTab;onSwitch?:(tab:LibraryTab)=>void;onClose:()=>void;footer?:ReactNode;children:ReactNode}&LibrarySizeProps){
 return <Panel kind="library" expanded={expanded} title={onSwitch?"Библиотека":tab==="tokens"?"Токены":"Локации"} onClose={onClose} footer={footer}
  headerActions={<Button className="library-expand" icon={expanded?ChevronDown:ChevronUp} aria-expanded={expanded} aria-label={expanded?"Свернуть библиотеку":"Развернуть библиотеку"} onClick={onExpand}/>}
  headingContent={onSwitch?<div className="library-tabs" role="group" aria-label="Раздел библиотеки">
   <Button active={tab==="locations"} onClick={()=>onSwitch("locations")}>Локации</Button>
   <Button active={tab==="tokens"} onClick={()=>onSwitch("tokens")}>Токены</Button>
  </div>:undefined}>
  {children}
 </Panel>;
}
