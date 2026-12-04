import type {ReactNode} from "react";
import {Button,Panel} from "./components";
export type LibraryTab="locations"|"tokens";
export type LibrarySizeProps={expanded:boolean;onExpand:()=>void};
export function LibraryPanel({tab,onClose,footer,children,expanded}:{tab:LibraryTab;onClose:()=>void;footer?:ReactNode;children:ReactNode}&LibrarySizeProps){
 return <Panel kind="library" expanded={expanded} title={tab==="locations"?"Локации":"Токены"} onClose={onClose} footer={<Button className="wide" onClick={onClose}>Готово</Button>}
  headerActions={<div className="library-add">{footer}</div>}>
  {children}
 </Panel>;
}
