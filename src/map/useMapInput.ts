import {useEffect,useRef,useState,type RefObject,type PointerEvent,type MouseEvent} from "react";
import type {Auth,Camera,Location,Mark,Token,LiveInput} from "../../shared/model";
import {fit,constrainCamera,toWorld,zoomAt,type Point,type Viewport} from "./camera";
import {Gestures,type GestureAction} from "./gestures";
import {markHit} from "./markHit";
import {tokenHits} from "./tokenSize";
import {useMapDrawing} from "./useMapDrawing";
import type {MapCanvasProps,Tool} from "./mapTypes";
type Props=Pick<MapCanvasProps,"auth"|"location"|"tokens"|"marks"|"tool"|"onCamera"|"onTap"|"onDraw"|"onErase"|"onLive"|"onSelect"|"onError">&{host:RefObject<HTMLDivElement|null>;c:Camera;size:Viewport;scale:number;readonly:boolean;realtime:boolean};
export function useMapInput({host,c,size,scale,auth,location,tokens,marks,tool,onCamera,onTap,onDraw,onErase,onLive,onSelect,onError,readonly,realtime}:Props){
 const gestures=useRef(new Gestures());
 const [localPing,setLocalPing]=useState<Point|null>(null);
 const press=useRef<{point:Point;timer:ReturnType<typeof setTimeout>}|null>(null),pingTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const view=useRef({c,scale,size,location});
 view.current={c,scale,size,location};
 const updateCamera=(next:Camera)=>{
  const v=view.current;view.current={...v,c:next,scale:fit(v.location,v.size)*next.zoom};onCamera(next);
 };
 const world=(p:Point)=>{const v=view.current;return toWorld(p,v.c,v.location,v.size);};
 const drawing=useMapDrawing({auth,location,marks,tool,scale,world,realtime,onDraw,onErase,onLive});
 const cancelPress=()=>{if(press.current)clearTimeout(press.current.timer);press.current=null;};
 const cancel=()=>{gestures.current.reset();drawing.cancel();cancelPress();};
 const latest=useRef({cancel,ping:(_p:Point)=>{},updateCamera,readonly});
 latest.current={cancel,ping:(p:Point)=>pingAt(p),updateCamera,readonly};
 useEffect(()=>{return()=>{cancelPress();drawing.clearLive();clearTimeout(pingTimer.current);};},[location.id,onLive]);
 useEffect(()=>{if(!realtime||readonly){cancelPress();drawing.clearLive();setLocalPing(null);}},[realtime,readonly]);
 useEffect(()=>{cancel();},[location.id,tool.kind,readonly]);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  const wheel=(e:WheelEvent)=>{
   if(latest.current.readonly)return;
   e.preventDefault();const r=el.getBoundingClientRect(),v=view.current;
   latest.current.updateCamera(zoomAt(v.c,{x:e.clientX-r.left,y:e.clientY-r.top},Math.exp(-e.deltaY*.002),v.location,v.size));
  };
  const prevent=(e:Event)=>e.preventDefault();
  el.addEventListener("wheel",wheel,{passive:false});el.addEventListener("gesturestart",prevent);
  return()=>{el.removeEventListener("wheel",wheel);el.removeEventListener("gesturestart",prevent);};
 },[host]);
 const coords=(e:{clientX:number;clientY:number})=>{const r=host.current!.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 function pingAt(p:Point){
  if(!realtime||readonly||tool.kind!=="view")return;
  const w=world(p);
  if(w.x<0||w.y<0||w.x>location.width||w.y>location.height)return;
  if(tokenHits(tokens,location,scale,w).length||marks.some(m=>markHit(m,w,scale)))return;
  if(onLive({type:"live.ping",locationId:location.id,x:w.x,y:w.y})){
   setLocalPing(w);clearTimeout(pingTimer.current);pingTimer.current=setTimeout(()=>setLocalPing(null),4000);gestures.current.reset();
  }
 }
 const selectAt=(p:Point)=>{
  const w=world(p);
  if(tool.kind!=="view"){if(w.x>=0&&w.y>=0&&w.x<=location.width&&w.y<=location.height)onTap(w);else onError("Выберите точку внутри изображения");return;}
  const hits:(Token|Mark)[]=tokenHits(tokens,location,scale,w);
  for(const mark of [...marks].reverse())if(markHit(mark,w,scale))hits.push(mark);
  onSelect(hits,p);
 };
 const apply=(actions:GestureAction[])=>{
  for(const action of actions){
   if(action.type==="cancel"){drawing.cancel();cancelPress();}
   else if(action.type==="begin")drawing.begin(action.point);
   else if(action.type==="draw")drawing.draw(action.point);
   else if(action.type==="commit")drawing.commit();
   else if(action.type==="tap")selectAt(action.point);
   else if(action.type==="pan"){
    const v=view.current;updateCamera(constrainCamera({...v.c,x:v.c.x-action.dx/v.scale,y:v.c.y-action.dy/v.scale},v.location,v.size));
   }else if(action.type==="pinch"){
    const v=view.current,n=zoomAt(v.c,action.anchor,action.factor,v.location,v.size),s=fit(v.location,v.size)*n.zoom;
    updateCamera(constrainCamera({...n,x:n.x-(action.target.x-action.anchor.x)/s,y:n.y-(action.target.y-action.anchor.y)/s},v.location,v.size));
   }
  }
 };
 const onPointerDown=(e:PointerEvent<HTMLDivElement>)=>{
  if(readonly||e.button!==0)return;
  host.current!.setPointerCapture(e.pointerId);const p=coords(e);cancelPress();
  if(tool.kind==="view"&&realtime&&gestures.current.pointers.size===0&&e.pointerType!=="mouse")press.current={point:p,timer:setTimeout(()=>{press.current=null;latest.current.ping(p);},550)};
  apply(gestures.current.down(e.pointerId,p,drawing.drawing||drawing.erasing,drawing.erasing));
 };
 const onPointerMove=(e:PointerEvent<HTMLDivElement>)=>{
  if(readonly)return;const p=coords(e);if(press.current&&Math.hypot(p.x-press.current.point.x,p.y-press.current.point.y)>6)cancelPress();apply(gestures.current.move(e.pointerId,p));
 };
 const onPointerUp=(e:PointerEvent<HTMLDivElement>)=>{if(readonly)return;cancelPress();apply(gestures.current.up(e.pointerId,coords(e)));};
 return {draft:drawing.draft,erased:drawing.erased,localPing,handlers:{onPointerDown,onPointerMove,onPointerUp,onPointerCancel:cancel,onLostPointerCapture:(e:PointerEvent<HTMLDivElement>)=>{if(gestures.current.pointers.has(e.pointerId))cancel();},onContextMenu:(e:MouseEvent<HTMLDivElement>)=>{e.preventDefault();if(e.button===2)pingAt(coords(e));}}};
}
