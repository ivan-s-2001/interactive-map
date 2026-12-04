import {useEffect,useRef,useState} from "react";
import {Maximize,Minimize,LogOut} from "lucide-react";
import type {Auth,State,LiveEvent} from "../../shared/model";
import {MapCanvas} from "../map/MapCanvas";
import {useBroadcastCamera} from "../map/useBroadcastCamera";
import {Button} from "./components";
const noop=()=>{};
export function ScreenPreview({auth,state,liveEvents,onError}:{auth:Auth;state:State|null;liveEvents:Exclude<LiveEvent,{type:"live.clear"}>[];onError:(s:string)=>void}){
 const l=state?.locations.find(l=>l.id===state.broadcast.locationId);
 const camera=useBroadcastCamera(l?state?.broadcast.camera:undefined,l?l.id+":"+l.image:undefined);
 return <div className="screen-preview screen-preview-local" aria-label="Предпросмотр общего экрана">
  {l&&state?<MapCanvas key={l.id+":"+l.image} auth={auth} location={l} tokens={state.tokens.filter(t=>t.locationId===l.id)}
    marks={state.marks.filter(m=>m.locationId===l.id)} camera={camera} readonly tool={{kind:"view"}} onCamera={noop} onTap={noop} onDraw={noop} onErase={noop}
    onSelect={noop} onError={onError} onLive={()=>false} liveEvents={liveEvents.filter(e=>e.locationId===l.id)}/>:<span>Показ остановлен</span>}
 </div>;
}
export function ScreenControls({onExit,onError}:{onExit:()=>void;onError:(s:string)=>void}){
 const [visible,setVisible]=useState(true),[fullscreen,setFullscreen]=useState(!!document.fullscreenElement);
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const show=()=>{setVisible(true);clearTimeout(timer.current);timer.current=setTimeout(()=>{if(!root.current?.contains(document.activeElement))setVisible(false);},5000);};
  const change=()=>{setFullscreen(!!document.fullscreenElement);show();};
  show();window.addEventListener("pointermove",show);window.addEventListener("pointerdown",show);window.addEventListener("keydown",show);document.addEventListener("fullscreenchange",change);
  return()=>{clearTimeout(timer.current);window.removeEventListener("pointermove",show);window.removeEventListener("pointerdown",show);window.removeEventListener("keydown",show);document.removeEventListener("fullscreenchange",change);};
 },[]);
 return <div ref={root} className={"screen-controls "+(visible?"visible":"")}>
  {document.fullscreenEnabled&&<Button icon={fullscreen?Minimize:Maximize} onClick={async e=>{if(e.detail>0)e.currentTarget.blur();try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{onError("Полноэкранный режим недоступен");}}}>{fullscreen?"Выйти из полноэкранного":"На весь экран"}</Button>}
  <Button icon={LogOut} onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});onExit();}}>Выйти</Button>
 </div>;
}
