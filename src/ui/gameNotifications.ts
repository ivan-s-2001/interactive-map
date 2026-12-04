import type {Auth,State} from "../../shared/model";
import {ownedPlayerTokens,playerParticipation} from "../../shared/permissions";
export type Notice={key:string;text:string};
const notice=(key:string,text:string):Notice=>({key,text});
/** Compare authorized snapshots only; do not infer private destinations or replay initial state. */
export function gameNotifications(before:State,after:State,auth:Pick<Auth,"role"|"participantId">):Notice[]{
 if(before.id!==after.id||auth.role==="screen")return [];
 const result:Notice[]=[];
 if(auth.role==="master"){
  for(const p of after.participants.filter(p=>p.role==="player")){
   const old=before.participants.find(x=>x.id===p.id);
   if(!old)result.push(notice("join:"+p.id,p.name+" присоединился к игре"));
   else if(!old.online&&p.online)result.push(notice("online:"+p.id,p.name+" снова на связи"));
   else if(old.online&&!p.online)result.push(notice("offline:"+p.id,p.name+" отключился"));
  }
  for(const t of after.tokens){
   const old=before.tokens.find(x=>x.id===t.id);
   if(t.purpose==="player"&&t.owner&&old&&old.owner!==t.owner){
    const p=after.participants.find(p=>p.id===t.owner);
    if(p)result.push(notice("assign:"+t.id,p.name+" — "+t.name));
   }
  }
  for(const p of before.participants.filter(p=>p.role==="player"))if(!after.participants.some(x=>x.id===p.id))result.push(notice("removed:"+p.id,p.name+" — доступ отозван"));
  const count=after.screenCount??0,prior=before.screenCount??0;
  if(count!==prior)result.push(notice("screens",count?"Экранов на связи: "+count:"Связь с общим экраном потеряна"));
 }else{
  const actor=auth.participantId,old=ownedPlayerTokens(before.tokens,actor),own=ownedPlayerTokens(after.tokens,actor);
  const added=own.filter(t=>!old.some(x=>x.id===t.id)),removed=old.filter(t=>!own.some(x=>x.id===t.id));
  if(added.length)result.push(notice("assigned","Ваш токен: "+added.map(t=>t.name).join(", ")));
  if(removed.length)result.push(notice("removed","Мастер изменил назначение ваших токенов"));
  if((before.activeSceneId??null)!==(after.activeSceneId??null)){
   result.push(notice("scene",after.activeSceneId?"Сцена: "+(after.locations.find(l=>l.id===after.activeSceneId)?.name??"новая локация"):"Мастер закрыл сцену"));
  }
  const mode=playerParticipation(after,actor),prior=playerParticipation(before,actor);
  if(mode!==prior&&mode==="active")result.push(notice("participation","Ваш токен в сцене. Управление доступно"));
  else if(prior==="active"&&mode==="observer")result.push(notice("participation","Ваш токен вне активной сцены. Режим наблюдения"));
  else if(prior==="active"&&mode==="unplaced")result.push(notice("participation","Ваш токен не размещён"));
 }
 return result;
}
