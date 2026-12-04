import {randomInt} from "node:crypto";
import {secret,Store} from "./store.ts";
import type {Auth} from "../shared/model.ts";
type Pair={code:string;key:string;expires:number;auth?:Auth};
/** Six-digit code is an approval handle, not a credential. Only the screen knows its poll secret. */
export class ScreenPairing{
 private entries=new Map<string,Pair>();
 private attempts=new Map<string,{count:number;until:number}>();
 cleanup(now=Date.now()){
  for(const [key,p] of this.entries)if(p.expires<=now)this.entries.delete(key);
  for(const [key,a] of this.attempts)if(a.until<=now)this.attempts.delete(key);
 }
 create(now=Date.now()){
  this.cleanup(now);if(this.entries.size>=500)throw Error("Слишком много ожидающих экранов");
  let code:string;do{code=String(randomInt(100000,1000000));}while([...this.entries.values()].some(p=>p.code===code));
  const p={code,key:secret(),expires:now+5*60_000};this.entries.set(p.key,p);return {...p};
 }
 approve(store:Store,master:Auth,code:string,now=Date.now()){
  if(store.authenticate(master)!=="master")throw Error("Нет доступа");
  this.cleanup(now);
  const a=this.attempts.get(master.participantId)??{count:0,until:now+60_000};
  this.attempts.set(master.participantId,a);if(++a.count>8)throw Error("Слишком много попыток. Подождите минуту");
  const p=[...this.entries.values()].find(p=>p.code===code&&!p.auth);
  if(!p)throw Error("Код недействителен или уже использован");
  p.auth=store.identity(master.gameId,"screen");
 }
 poll(key:string,now=Date.now()){
  this.cleanup(now);const p=this.entries.get(key);
  if(!p)return {status:"expired" as const};
  if(!p.auth)return {status:"waiting" as const};
  // Keep the response retrievable by the private key until expiration in case the network drops.
  return {status:"connected" as const,auth:p.auth};
 }
 revoke(gameId:string,actor?:string){for(const [key,p] of this.entries)if(p.auth?.gameId===gameId&&(!actor||p.auth.participantId===actor))this.entries.delete(key);}
}
