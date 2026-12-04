import {useState} from "react";
import type {Tool} from "../map/MapCanvas";
import {Users,Pencil,ChevronUp,ChevronDown,Undo2,Redo2,Hand} from "./RodeoIcons";
import {Button} from "./components";
import {DrawingWorkbench} from "./DrawingWorkbench";
type Props={panel:string;tool:Tool;color:string;width:number;palette:string[];locked:boolean;enabled:boolean;undo:boolean;redo:boolean;setPanel:(panel:string)=>void;setTool:(tool:Tool)=>void;setColor:(color:string)=>void;setWidth:(width:number)=>void;cancelPlacement:()=>void;clearSelection:()=>void;onUndo:()=>void;onRedo:()=>void};
export function MapTools({panel,tool,color,width,palette,locked,enabled,undo,redo,setPanel,setTool,setColor,setWidth,cancelPlacement,clearSelection,onUndo,onRedo}:Props){
 const [collapsed,setCollapsed]=useState(false);
 const choose=()=>{if(locked)return;cancelPlacement();setPanel("");clearSelection();};
 const draw=()=>{if(!enabled)return;cancelPlacement();setPanel("draw");clearSelection();setTool({kind:"free",color,width});};
 return <>
 <Button className="tools-toggle" icon={collapsed?ChevronDown:ChevronUp} aria-label={collapsed?"Развернуть инструменты":"Свернуть инструменты"} aria-expanded={!collapsed} disabled={locked} onClick={()=>setCollapsed(v=>!v)}/>
 {panel!=="draw"&&!collapsed&&<nav className="toolbar" aria-label="Инструменты карты">
  <Button icon={Hand} aria-label="Выбрать и перемещать" title="Выбрать и перемещать" active={tool.kind==="view"&&!panel} disabled={locked} onClick={choose}>Выбрать</Button>
  <Button icon={Pencil} disabled={!enabled} onClick={draw}>Разметка</Button>
  <div className="toolbar-divider"/>
  <Button icon={Undo2} aria-label="Отменить последнее" disabled={!enabled||!undo} onClick={onUndo}/>
  <Button icon={Redo2} aria-label="Повторить последнее" disabled={!enabled||!redo} onClick={onRedo}/>
 </nav>}
 {panel==="draw"&&<DrawingWorkbench tool={tool} color={color} width={width} palette={palette} enabled={enabled} undo={undo} redo={redo}
  onTool={setTool} onColor={c=>{setColor(c);if("color" in tool)setTool({...tool,color:c});}}
  onWidth={w=>{setWidth(w);if("width" in tool)setTool({...tool,width:w});}}
  onUndo={onUndo} onRedo={onRedo} onClose={()=>{if(!locked){setTool({kind:"view"});setPanel("");}}}/>}
 </>;
}
