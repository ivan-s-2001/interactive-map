import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {Maximize,Minimize,LogOut} from "lucide-react";
import type {Auth,State,LiveEvent} from "../../shared/model";
import {MapCanvas} from "../map/MapCanvas";
import {useBroadcastCamera} from "../map/useBroadcastCamera";
import {Button} from "./components";
import {api} from "../api";
import {projectorEnabled,validAspect,containViewport} from "../../shared/projectorCamera";
const noop=()=>{};
type SceneProps={auth:Auth;state:State|null;liveEvents:Exclude<LiveEvent,{type:"live.clear"}>[];onError:(s:string)=>void};
export function ScreenScene({auth,state,liveEvents,onError,preview=false,online=true}:SceneProps&{preview?:boolean;online?:boolean}){
 const host=useRef<HTMLDivElement>(null),[size,setSize]=useState({width:0,height:0});
 useLayoutEffect(()=>{
  const el=host.current;if(!el)return;
  const update=()=>{const r=el.getBoundingClientRect();setSize({width:r.width,height:r.height});};
  update();const ro=new ResizeObserver(update);ro.observe(el);return()=>ro.disconnect();
 },[]);
 const aspect=validAspect(state?.broadcast.aspect??(preview?undefined:size.height>0?size.width/size.height:undefined));
 // The real display announces its actual viewport, not its physical panel resolution.
 const actual=size.width>0&&size.height>0?validAspect(size.width/size.height):undefined;
 useEffect(()=>{
  if(preview||!online||actual===undefined)return;
  const report=()=>void api("screens/viewport",{aspect:actual},auth).catch(()=>{});
  report();const timer=setInterval(report,20000);return()=>clearInterval(timer);
 },[preview,online,actual,auth.gameId,auth.participantId,auth.secret,state?.broadcast.locked]);
 const l=state?.locations.find(l=>l.id===state.broadcast.locationId);
 const tokens=useMemo(()=>state?.tokens.filter(t=>t.locationId===l?.id)??[],[state?.tokens,l?.id]);
 const marks=useMemo(()=>state?.marks.filter(m=>m.locationId===l?.id)??[],[state?.marks,l?.id]);
 const sceneEvents=useMemo(()=>liveEvents.filter(e=>e.locationId===l?.id),[liveEvents,l?.id]);
 const camera=useBroadcastCamera(l?state?.broadcast.camera:undefined,l?l.id+":"+l.image:undefined);
 const frame=containViewport(size.width,size.height,aspect);
 return <div ref={host} className={preview?"screen-preview screen-preview-local":"projector-scene"} style={preview?{aspectRatio:String(aspect)}:undefined} aria-label={preview?"Предпросмотр проектора":"Проектор"}>
  {l&&state&&frame.width>0&&frame.height>0?<div className="projector-frame" style={frame}>
   <MapCanvas key={l.id+":"+l.image} auth={auth} location={l} tokens={tokens}
    marks={marks} camera={camera} readonly tool={{kind:"view"}} onCamera={noop} onTap={noop} onDraw={noop} onErase={noop}
    onSelect={noop} onError={onError} onLive={()=>false} liveEvents={sceneEvents}/>
  </div>:<div className="projector-waiting"><span>{!online?"Подключение…":state&&!projectorEnabled(state.broadcast)?"Показ остановлен":preview?"Ожидание сцены":"Ожидаем сцену мастера"}</span></div>}
 </div>;
}
export function ScreenPreview(props:SceneProps){return <ScreenScene {...props} preview/>;}
export function ScreenControls({onExit,onError}:{onExit:()=>void;onError:(s:string)=>void}){
 const [visible,setVisible]=useState(true),[fullscreen,setFullscreen]=useState(!!document.fullscreenElement);
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const show=()=>{setVisible(true);clearTimeout(timer.current);timer.current=setTimeout(()=>{if(!root.current?.contains(document.activeElement))setVisible(false);},5000);};
  const change=()=>{setFullscreen(!!document.fullscreenElement);show();};
  show();window.addEventListener("pointermove",show);window.addEventListener("pointerdown",show);window.addEventListener("keydown",show);document.addEventListener("fullscreenchange",change);
  return()=>{clearTimeout(timer.current);window.removeEventListener("pointermove",show);window.removeEventListener("pointerdown",show);window.removeEventListener("keydown",show);document.removeEventListener("fullscreenchange",change);};
 },[]);
 return <div ref={root} className={"screen-controls "+(visible?"visible":"")} data-fullscreen={fullscreen}>
  {document.fullscreenEnabled&&<Button icon={fullscreen?Minimize:Maximize} onClick={async e=>{if(e.detail>0)e.currentTarget.blur();try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{onError("Полноэкранный режим недоступен");}}}>{fullscreen?"Выйти из полноэкранного":"На весь экран"}</Button>}
  <Button icon={LogOut} onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});onExit();}}>Выйти</Button>
 </div>;
}
