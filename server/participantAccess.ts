import type {Auth,State} from "../shared/model.ts";
import {Store} from "./store.ts";
/** Revoke one credential without deleting maps, tokens or marks. Master only. */
export function revokeParticipant(store:Store,master:Auth,actor:string,kind:"player"|"screen"):State{
 if(store.authenticate(master)!=="master"||actor===master.participantId)throw Error("Нет доступа");
 return store.transaction(()=>{
  const s=store.load(master.gameId);
  const identity=store.db.prepare("SELECT role FROM identities WHERE game=? AND id=?").get(s.id,actor) as {role:string}|undefined;
  if(identity?.role!==kind)throw Error("Участник недоступен");
  store.db.prepare("DELETE FROM identities WHERE game=? AND id=?").run(s.id,actor);
  store.db.prepare("DELETE FROM recovery_links WHERE game=? AND actor=?").run(s.id,actor);
  if(kind==="player"){
   s.participants=s.participants.filter(p=>p.id!==actor);
   s.tokens=s.tokens.map(t=>t.owner===actor?{...t,owner:null,purpose:"player",version:t.version+1,appearanceVersion:(t.appearanceVersion??0)+1,positionVersion:(t.positionVersion??0)+1}:t);
   s.revision++;store.save(s);
  }
  return s;
 });
}
