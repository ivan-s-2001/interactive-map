import {persistentStorage} from "./browserStorage";
import type {Auth} from "../../shared/model";
import {initialAuth} from "./savedGames";
const key="near:screen-session";
export function routeAuth(route:string):Auth|null{
 const p=new URLSearchParams(route.replace(/^#/,""));
 if(p.get("role")!=="screen")return initialAuth(route);
 if(p.get("key"))return null;
 try{
  const a=JSON.parse(persistentStorage.getItem(key)??"null") as Auth|null;
  return a?.role==="screen"&&typeof a.secret==="string"&&typeof a.gameId==="string"&&typeof a.participantId==="string"&&(!p.get("game")||a.gameId===p.get("game"))?a:null;
 }catch{return null;}
}
export function rememberScreen(a:Auth){if(a.role==="screen")persistentStorage.setItem(key,JSON.stringify(a));}
export function forgetScreen(){persistentStorage.removeItem(key);}
