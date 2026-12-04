import {persistentStorage} from "../ui/browserStorage";
import type {Camera} from "../../shared/model";
export type Cameras=Record<string,Camera>;
export function parseCameras(raw:string|null):Cameras{
 try{
  const value:unknown=JSON.parse(raw??"{}");
  if(!value||typeof value!=="object"||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).filter(([id,c])=>id!=="__proto__"&&id!=="constructor"&&id!=="prototype"&&c&&typeof c==="object"&&Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.zoom)&&c.zoom>0).map(([id,c])=>[id,{x:c.x,y:c.y,zoom:c.zoom}]));
 }catch{return {};}
}
export function readCameras(gameId:string|null,storage:Pick<Storage,"getItem">=persistentStorage):Cameras{
 if(!gameId)return {};
 try{return parseCameras(storage.getItem("near:cameras:"+gameId));}catch{return {};}
}
export function writeCameras(gameId:string|null,cameras:Cameras,storage:Pick<Storage,"setItem">=persistentStorage){
 if(!gameId)return;
 try{storage.setItem("near:cameras:"+gameId,JSON.stringify(cameras));}catch{/* Camera remains usable if storage is unavailable or full. */}
}
export function remapCamera(camera:Camera,old:{width:number;height:number},next:{width:number;height:number}):Camera{
 return {...camera,x:camera.x*next.width/old.width,y:camera.y*next.height/old.height};
}
