import {canEditLocation} from "../shared/permissions.ts";
import { z } from "zod";
import type { Auth, Role, State, LiveEvent } from "../shared/model.ts";
import { newMarkWorldWidth } from "../shared/model.ts";
const locationId=z.string().uuid();
const coordinate=z.number().finite().min(0).max(32768);
const sceneVersion=z.number().int().min(0).optional();
export const liveSchema=z.discriminatedUnion("type",[
  z.object({type:z.literal("live.ping"),locationId,sceneVersion,x:coordinate,y:coordinate}).strict(),
  z.object({type:z.literal("live.stroke"),locationId,sceneVersion,kind:z.enum(["free","line","arrow","circle","rect"]),points:z.array(coordinate).min(4).max(1024),color:z.string().regex(/^#[0-9a-f]{6}$/i),width:z.number().min(1).max(30)}).strict(),
  z.object({type:z.literal("live.clear"),locationId,sceneVersion}).strict()
]);
export function canSeeLive(s:State, role:Role, actor:string, location:string){
  return s.locations.some(l=>l.id===location) && (role==="master" || (role==="screen" ? s.broadcast.locationId===location : s.activeSceneId===location));
}
export function liveEvent(s:State,auth:Auth,role:Role,connectionId:string,input:unknown):LiveEvent {
  const c=liveSchema.parse(input);
  const l=s.locations.find(l=>l.id===c.locationId);
  if(role==="player"&&((c.sceneVersion??0)!==(s.sceneVersion??0)||!canEditLocation(s,role,auth.participantId,c.locationId)))throw Error("Локация недоступна");
  if(role==="screen" || !l || !canSeeLive(s,role,auth.participantId,l.id)) throw Error("Локация недоступна");
  const actor=auth.participantId;
  if(c.type==="live.clear") return {...c,id:connectionId};
  if(c.type==="live.ping"){
    if(c.x>l.width || c.y>l.height) throw Error("Точка вне карты");
    const token=s.tokens.find(t=>t.owner===actor && t.purpose==="player");
    return {...c,id:crypto.randomUUID(),actor,color:token?.color??"#ffd45b",name:role==="master"?"Мастер":token?.name??"Игрок"};
  }
  if(c.points.length%2 || (c.kind!=="free" && c.points.length!==4) || c.points.some((v,i)=>v>(i%2===0?l.width:l.height))) throw Error("Некорректная геометрия");
  return {type:c.type,id:connectionId,actor,locationId:l.id,mark:{id:connectionId,owner:actor,locationId:l.id,kind:c.kind,points:c.points,color:c.color,width:c.width,worldWidth:newMarkWorldWidth(l,c.width),version:0}};
}
