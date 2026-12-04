import {persistentStorage} from "./browserStorage";
import type {Auth} from "../../shared/model";
export type SavedGame={auth:Auth;name:string;lastOpened:number};
const prefix="near:auth:";
const infoPrefix="near:game-info:";
const valid=(a:unknown):a is Auth=>{
 if(!a||typeof a!=="object")return false;
 const v=a as Auth;
 return typeof v.gameId==="string"&&typeof v.participantId==="string"&&typeof v.secret==="string"&&(v.role==="master"||v.role==="player");
};
function read(storage:Storage,key:string):unknown{try{return JSON.parse(storage.getItem(key)??"null");}catch{return null;}}
export function savedAuth(gameId:string,storage:Storage=persistentStorage):Auth|null{
 const a=read(storage,prefix+gameId);return valid(a)&&a.gameId===gameId?a:null;
}
export function savedGames(storage:Storage=persistentStorage):SavedGame[]{
 const games:SavedGame[]=[];
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);if(!key?.startsWith(prefix))continue;
  const auth=savedAuth(key.slice(prefix.length),storage);if(!auth)continue;
  const info=read(storage,infoPrefix+auth.gameId) as {name?:string;lastOpened?:number}|null;
  games.push({auth,name:typeof info?.name==="string"?info.name:"Сохранённая игра",lastOpened:typeof info?.lastOpened==="number"?info.lastOpened:0});
 }
 const legacy=read(storage,"near:last");
 if(valid(legacy)&&!games.some(g=>g.auth.gameId===legacy.gameId))games.push({auth:legacy,name:"Сохранённая игра",lastOpened:0});
 return games.sort((a,b)=>b.lastOpened-a.lastOpened);
}
export function rememberGame(auth:Auth,name?:string,storage:Storage=persistentStorage){
 if(auth.role==="screen")return;
 const prev=read(storage,infoPrefix+auth.gameId) as {name?:string}|null;
 storage.setItem(prefix+auth.gameId,JSON.stringify(auth));
 storage.setItem("near:last",JSON.stringify(auth));
 storage.setItem(infoPrefix+auth.gameId,JSON.stringify({name:name??prev?.name??"Сохранённая игра",lastOpened:Date.now()}));
}
export function forgetGame(gameId:string,storage:Storage=persistentStorage){
 for(const k of [prefix+gameId,infoPrefix+gameId,"near:links:"+gameId,"near:cameras:"+gameId])storage.removeItem(k);
 const legacy=read(storage,"near:last");if(valid(legacy)&&legacy.gameId===gameId)storage.removeItem("near:last");
}
export function initialAuth(hash:string,storage:Storage=persistentStorage){
 const p=new URLSearchParams(hash.replace(/^#/,"")),game=p.get("game"),role=p.get("role");
 if(!game||role==="screen"||role==="recovery"||role==="master-recovery")return null;
 const a=savedGames(storage).find(g=>g.auth.gameId===game)?.auth??null;
 return a&&(!role||a.role===role)?a:null;
}
export function inviteHash(value:string,origin:string){
 const url=new URL(value.trim(),origin);
 const p=new URLSearchParams(url.hash.slice(1));
 if(url.origin!==origin||!p.get("game")||!p.get("key")||!["player","screen","recovery","master-recovery"].includes(p.get("role")??""))throw Error("Вставьте ссылку приглашения на этом сервере");
 return url.hash;
}
