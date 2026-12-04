import {useRef,useState} from "react";
import {newMarkWorldWidth,type Mark,type Auth,type Location,type LiveInput} from "../../shared/model";
import {simplify,type Point} from "./camera";
import {eraseHits} from "./markHit";
import {extendStroke,sampleStroke} from "./strokeGeometry";
import type {Tool} from "./mapTypes";
type Props={auth:Auth;location:Location;marks:Mark[];tool:Tool;scale:number;world:(p:Point)=>Point;realtime:boolean;onDraw:(m:Omit<Mark,"id"|"owner"|"version">)=>void;onErase:(locationId:string,marks:{id:string;version:number}[])=>void;onLive:(event:LiveInput)=>boolean};
export function useMapDrawing({auth,location,marks,tool,scale,world,realtime,onDraw,onErase,onLive}:Props){
 const [draft,setDraft]=useState<Mark|null>(null),[erased,setErased]=useState<string[]>([]);
 const stroke=useRef<number[]>([]),erasingMarks=useRef(new Map<string,{id:string;version:number}>()),erasePoint=useRef<Point|null>(null);
 const lastLive=useRef(0),hasLiveStroke=useRef(false);
 const clearLive=()=>{if(hasLiveStroke.current)onLive({type:"live.clear",locationId:location.id});hasLiveStroke.current=false;lastLive.current=0;};
 const clearErase=()=>{erasingMarks.current.clear();erasePoint.current=null;setErased(old=>old.length?[]:old);};
 const cancel=()=>{stroke.current=[];setDraft(null);clearErase();clearLive();};
 const drawPoint=(p:Point)=>{const w=world(p);return {x:Math.min(location.width,Math.max(0,w.x)),y:Math.min(location.height,Math.max(0,w.y))};};
 const drawing="width" in tool,erasing=tool.kind==="erase";
 const collectErase=(p:Point)=>{
  const w=world(p);
  for(const mark of eraseHits(marks,erasePoint.current??w,w,scale,auth.participantId,auth.role==="master")){
   if(erasingMarks.current.size>=100)break;
   if(!erasingMarks.current.has(mark.id))erasingMarks.current.set(mark.id,{id:mark.id,version:mark.version});
  }
  erasePoint.current=w;
  setErased(old=>old.length===erasingMarks.current.size?old:[...erasingMarks.current.keys()]);
 };
 const begin=(p:Point)=>{if(erasing){clearErase();collectErase(p);}else if(drawing){const w=drawPoint(p);stroke.current=[w.x,w.y];}};
 const draw=(p:Point)=>{
  if(erasing){collectErase(p);return;}
  if(!("width" in tool))return;
  stroke.current=extendStroke(stroke.current,drawPoint(p),tool.kind==="free");
  setDraft({id:"draft",owner:auth.participantId,version:0,locationId:location.id,kind:tool.kind,points:[...stroke.current],color:tool.color,width:tool.width,worldWidth:newMarkWorldWidth(location,tool.width)});
  if(realtime&&Date.now()-lastLive.current>=80){
   if(onLive({type:"live.stroke",locationId:location.id,kind:tool.kind,points:sampleStroke(stroke.current,512),color:tool.color,width:tool.width})){lastLive.current=Date.now();hasLiveStroke.current=true;}
  }
 };
 const commit=()=>{
  if(erasing){const items=[...erasingMarks.current.values()];clearErase();if(items.length)onErase(location.id,items);return;}
  if(!("width" in tool))return;
  clearLive();
  if(stroke.current.length>=4)onDraw({locationId:location.id,kind:tool.kind,points:simplify(stroke.current,1.3/scale),color:tool.color,width:tool.width});
  stroke.current=[];setDraft(null);
 };
 return {draft,erased,drawing,erasing,begin,draw,commit,cancel,clearLive};
}
