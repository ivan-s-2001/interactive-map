import {Store,hash,secret} from "./store.ts";
import type {Auth} from "../shared/model.ts";
const TTL=15*60*1000;
export function issueRecovery(store:Store,master:Auth,participantId:string,now=Date.now()){
 if(store.authenticate(master)!=="master")throw Error("Нет доступа");
 return store.transaction(()=>{
  const s=store.load(master.gameId);
  if(!s.participants.some(p=>p.id===participantId&&p.role==="player")||
     !s.tokens.some(t=>t.owner===participantId&&t.purpose==="player"))
     throw Error("Игрок не имеет закреплённого токена");
  const key=secret(),expires=now+TTL;
  store.db.prepare("INSERT OR REPLACE INTO recovery_links(game,actor,hash,expires) VALUES(?,?,?,?)").run(s.id,participantId,hash(key),expires);
  return {key,expires};
 });
}
export function redeemRecovery(store:Store,gameId:string,key:string,now=Date.now()):Auth{
 return store.transaction(()=>{
  const row=store.db.prepare("SELECT actor,expires FROM recovery_links WHERE game=? AND hash=?").get(gameId,hash(key)) as {actor:string;expires:number}|undefined;
  if(!row||row.expires<=now)throw Error("Ссылка восстановления недействительна или истекла");
  const s=store.load(gameId);
  if(!s.tokens.some(t=>t.owner===row.actor&&t.purpose==="player"))throw Error("Токен больше не закреплён за игроком");
  const auth:Auth={gameId,participantId:row.actor,secret:secret(),role:"player"};
  const result=store.db.prepare("UPDATE identities SET hash=? WHERE game=? AND id=? AND role='player'").run(hash(auth.secret),gameId,row.actor);
  if(result.changes!==1)throw Error("Нет доступа");
  store.db.prepare("DELETE FROM recovery_links WHERE game=? AND actor=?").run(gameId,row.actor);
  return auth;
 });
}

/** A separate high-entropy, one-use backup credential. Never stored in plaintext. */
export function issueMasterRecovery(store:Store,master:Auth){
 if(store.authenticate(master)!=="master")throw Error("Нет доступа");
 return store.transaction(()=>{
  const key=secret();
  store.db.prepare("INSERT OR REPLACE INTO master_recovery(game,actor,hash) VALUES(?,?,?)").run(master.gameId,master.participantId,hash(key));
  return {key};
 });
}
export function redeemMasterRecovery(store:Store,gameId:string,key:string):Auth{
 return store.transaction(()=>{
  const row=store.db.prepare("SELECT actor FROM master_recovery WHERE game=? AND hash=?").get(gameId,hash(key)) as {actor:string}|undefined;
  if(!row)throw Error("Резервная ссылка недействительна или уже использована");
  const auth:Auth={gameId,participantId:row.actor,secret:secret(),role:"master"};
  const result=store.db.prepare("UPDATE identities SET hash=? WHERE game=? AND id=? AND role='master'").run(hash(auth.secret),gameId,row.actor);
  if(result.changes!==1)throw Error("Нет доступа");
  store.db.prepare("DELETE FROM master_recovery WHERE game=?").run(gameId);
  return auth;
 });
}
