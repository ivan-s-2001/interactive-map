import {useEffect,useRef,useState} from "react";
import type {Camera} from "../../shared/model";
import {interpolateCamera} from "./cameraMotion";
export function useBroadcastCamera(target:Camera|undefined,mapKey:string|undefined){
 const [rendered,setRendered]=useState<{key:string;camera:Camera}|null>(null);
 const current=useRef(rendered);
 useEffect(()=>{
  if(!target||!mapKey){current.current=null;setRendered(null);return;}
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const set=(camera:Camera)=>{const v={key:mapKey,camera};current.current=v;setRendered(v);};
  const from=current.current;
  if(!from||from.key!==mapKey||media.matches){set(target);return;}
  if(from.camera.x===target.x&&from.camera.y===target.y&&from.camera.zoom===target.zoom)return;
  const start=performance.now();let frame=0;
  const draw=(now:number)=>{const t=media.matches?1:Math.min(1,(now-start)/140);set(interpolateCamera(from.camera,target,t));if(t<1)frame=requestAnimationFrame(draw);};
  frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);
 },[target?.x,target?.y,target?.zoom,mapKey]);
 return rendered?.key===mapKey?rendered?.camera:target;
}
