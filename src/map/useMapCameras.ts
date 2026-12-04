import {useCallback,useEffect,useRef,useState,type SetStateAction} from "react";
import type {Auth,State,Location,Token} from "../../shared/model";
import {validAspect} from "../../shared/projectorCamera";
import {constrainCamera,initialDeviceCamera} from "./camera";
import {readCameras,writeCameras,remapCamera,type Cameras} from "./cameraStorage";
type Props={auth:Auth|null;state:State|null;loc:Location|undefined;own:Token|undefined;currentId:string|null|undefined;onGeometryChange:()=>void};
const EMPTY:Cameras={};
export function useMapCameras({auth,state,loc,own,currentId,onGeometryChange}:Props){
 const gameId=auth?.gameId??null;
 const [stored,setStored]=useState(()=>({gameId,cameras:readCameras(gameId)}));
 const cameras=stored.gameId===gameId?stored.cameras:EMPTY;
 const cameraGame=stored.gameId;
 const setCameras=useCallback((action:SetStateAction<Cameras>)=>setStored(old=>{
  if(old.gameId!==gameId)return old;
  const next=typeof action==="function"?action(old.cameras):action;
  return next===old.cameras?old:{gameId,cameras:next};
 }),[gameId]);
 const [mapViewport,setMapViewport]=useState<{id:string;width:number;height:number}|null>(null);
 const onMapViewport=useCallback((id:string,width:number,height:number)=>setMapViewport(v=>v?.id===id&&v.width===width&&v.height===height?v:{id,width,height}),[]);
 const knownGeometry=useRef(new Map<string,Location>());
 const geometryChange=useRef(onGeometryChange);geometryChange.current=onGeometryChange;
 const latest=useRef(stored);latest.current=stored;
 useEffect(()=>{setStored(old=>old.gameId===gameId?old:{gameId,cameras:readCameras(gameId)});},[gameId]);
 useEffect(()=>{knownGeometry.current.clear();setMapViewport(null);},[auth?.gameId,auth?.participantId,auth?.secret]);
 // Debounce writes during pan/pinch, flush the last valid view on navigation/pagehide.
 useEffect(()=>{
  if(!gameId||cameraGame!==gameId)return;
  const timer=setTimeout(()=>writeCameras(gameId,cameras),250);
  return()=>clearTimeout(timer);
 },[gameId,cameraGame,cameras]);
 useEffect(()=>{
  const flush=()=>{if(latest.current.gameId===gameId)writeCameras(gameId,latest.current.cameras);};
  window.addEventListener("pagehide",flush);
  return()=>{window.removeEventListener("pagehide",flush);flush();};
 },[gameId]);
  useEffect(()=>{
    if(!state||state.id!==gameId||cameraGame!==gameId)return;
    const previous=knownGeometry.current;
    const next=new Map(state.locations.map(l=>[l.id,l]));
    const changed=state.locations.filter(l=>previous.has(l.id)&&previous.get(l.id)!.image!==l.image);
    knownGeometry.current=new Map([...previous,...next]);
    if(!changed.length)return;
    setCameras(cs=>{
      const result={...cs};
      for(const l of changed){const old=previous.get(l.id)!,c=cs[l.id];if(c)result[l.id]=remapCamera(c,old,l);}
      return result;
    });
    if(changed.some(l=>l.id===currentId))geometryChange.current();
  },[state?.locations,currentId,cameraGame,gameId,setCameras]);
  useEffect(() => {
    if (auth?.role !== "player"||cameraGame!==auth.gameId) return;
    if (own?.locationId && loc) {
      const id = own.locationId;
      setCameras(cs => cs[id]?cs:({ ...cs, [id]: { ...initialDeviceCamera(loc, { width: innerWidth, height: innerHeight }), x: own.x, y: own.y } }));
    }
  }, [auth?.participantId,auth?.gameId,cameraGame,state?.sceneVersion,own?.id,own?.locationId,loc?.id]);

  const viewport=mapViewport&&mapViewport.id===loc?.id?mapViewport:{width:innerWidth,height:innerHeight};
  const camera = loc ? constrainCamera(cameras[loc.id]??initialDeviceCamera(loc,viewport),loc,viewport) : undefined;
  const cameraAspect=validAspect(viewport.width/viewport.height);

 return {cameras,setCameras,mapViewport,onMapViewport,camera,cameraAspect};
}
