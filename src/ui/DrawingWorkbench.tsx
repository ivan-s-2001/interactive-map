import {useState} from "react";
import {Check,Undo2,Redo2,Pencil,MoveUpRight,Slash,Circle,Square,Type,Eraser,ChevronDown} from "lucide-react";
import type {Tool} from "../map/MapCanvas";
import {Button} from "./components";
const tools=[
 {kind:"free",label:"Карандаш",icon:Pencil},
 {kind:"line",label:"Линия",icon:Slash},
 {kind:"arrow",label:"Стрелка",icon:MoveUpRight},
 {kind:"note",label:"Текст",icon:Type},
 {kind:"erase",label:"Ластик",icon:Eraser},
] as const;
export function DrawingWorkbench({tool,color,width,palette,enabled,undo,redo,onTool,onColor,onWidth,onUndo,onRedo,onClose}:{
 tool:Tool;color:string;width:number;palette:string[];enabled:boolean;undo:boolean;redo:boolean;
 onTool:(tool:Tool)=>void;onColor:(color:string)=>void;onWidth:(width:number)=>void;
 onUndo:()=>void;onRedo:()=>void;onClose:()=>void;
}){
 const [shape,setShape]=useState<"rect"|"circle">(tool.kind==="circle"?"circle":"rect");
 const [shapesOpen,setShapesOpen]=useState(false);
 const shapeActive=tool.kind==="rect"||tool.kind==="circle";
 const select=(kind:"free"|"line"|"arrow"|"note"|"erase"|"rect"|"circle")=>{
   setShapesOpen(false);onTool(kind==="note"||kind==="erase"?{kind}:{kind,color,width});
 };
 return <section className="drawing-workbench" aria-label="Режим разметки">
  <header className="drawing-heading">
   <Button icon={Check} onClick={onClose}>Готово</Button>
   <span>Разметка</span>
   <Button icon={Undo2} aria-label="Отменить последнее" disabled={!enabled||!undo} onClick={onUndo}/>
   <Button icon={Redo2} aria-label="Повторить последнее" disabled={!enabled||!redo} onClick={onRedo}/>
  </header>
  <div className="drawing-controls">
   <div className="drawing-options">
    {tool.kind==="erase"?<p className="drawing-tip">Коснитесь или проведите по рисункам. Два пальца — перемещение карты.</p>:<>
     <div className="drawing-colors" role="group" aria-label="Цвет разметки">
      {palette.map(c=><button type="button" key={c} className={"color-swatch"+(color===c?" selected":"")} style={{background:c}} aria-label={"Цвет "+c} aria-pressed={color===c} disabled={!enabled} onClick={()=>onColor(c)}/>)}
      <input className="drawing-custom" type="color" aria-label="Другой цвет разметки" value={color} disabled={!enabled} onChange={e=>onColor(e.target.value)}/>
     </div>
     {"width" in tool&&<div className="stroke-presets" role="group" aria-label="Толщина линии">
      {[{value:2,label:"Тонкая"},{value:4,label:"Обычная"},{value:8,label:"Толстая"}].map(p=><Button key={p.value} active={width===p.value} disabled={!enabled} onClick={()=>onWidth(p.value)}>{p.label}</Button>)}
     </div>}
    </>}
   </div>
   <div className="drawing-tools" role="toolbar" aria-label="Инструменты разметки">
    {tools.slice(0,3).map(t=><Button key={t.kind} icon={t.icon} aria-label={t.label} title={t.label} active={tool.kind===t.kind} disabled={!enabled} onClick={()=>select(t.kind)}/>)}
    <div className="drawing-shapes">
     <Button icon={shape==="rect"?Square:Circle} aria-label="Область: выбрать форму" aria-expanded={shapesOpen} active={shapeActive} disabled={!enabled} onClick={()=>{if(!shapeActive)onTool({kind:shape,color,width});setShapesOpen(v=>!v);}}><ChevronDown size={12} aria-hidden/></Button>
     {shapesOpen&&<div className="drawing-shape-menu" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setShapesOpen(false);}}}>
      <Button icon={Square} active={shape==="rect"} disabled={!enabled} onClick={()=>{setShape("rect");select("rect");}}>Прямоугольник</Button>
      <Button icon={Circle} active={shape==="circle"} disabled={!enabled} onClick={()=>{setShape("circle");select("circle");}}>Круг</Button>
     </div>}
    </div>
    {tools.slice(3).map(t=><Button key={t.kind} icon={t.icon} aria-label={t.label} title={t.label} active={tool.kind===t.kind} disabled={!enabled} onClick={()=>select(t.kind)}/>)}
   </div>
  </div>
 </section>;
}
