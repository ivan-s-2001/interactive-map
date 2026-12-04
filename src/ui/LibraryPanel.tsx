import type {ReactNode} from "react";
import {Button,Panel} from "./components";
export type LibraryTab="locations"|"tokens";
export type LibrarySizeProps={expanded:boolean;onExpand:()=>void};
export function LibraryPanel({tab,onSwitch,onClose,footer,children,expanded,onExpand}:{tab:LibraryTab;onSwitch?:(tab:LibraryTab)=>void;onClose:()=>void;footer?:ReactNode;children:ReactNode}&LibrarySizeProps){
 return <Panel kind="library" expanded={expanded} title="Ресурсы" onClose={onClose} footer={<Button className="wide" onClick={onClose}>Готово</Button>}
  headerActions={<div className="resource-add">{footer}</div>}>
  {onSwitch&&<div className="library-tabs" role="group" aria-label="Раздел библиотеки">
   <Button active={tab==="locations"} onClick={()=>onSwitch("locations")}>Сцены</Button>
   <Button active={tab==="tokens"} onClick={()=>onSwitch("tokens")}>Токены</Button>
  </div>}
  {children}
 </Panel>;
}
