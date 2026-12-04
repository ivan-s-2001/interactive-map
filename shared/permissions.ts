import type {State,Role,Token} from "./model.ts";
type SceneState=Pick<State,"activeSceneId"|"tokens"|"locations">;
export function ownedPlayerTokens(tokens:Token[],actor:string){
 return tokens.filter(t=>t.owner===actor&&t.purpose!=="master");
}
export function canEditLocation(s:SceneState,role:Role,actor:string,locationId:string|undefined|null){
 return !!locationId&&s.locations.some(l=>l.id===locationId)&&(role==="master"||role==="player"&&s.activeSceneId===locationId&&ownedPlayerTokens(s.tokens,actor).some(t=>t.locationId===locationId&&!t.sceneStatus));
}
export type PlayerMode="unassigned"|"unplaced"|"waiting"|"observer"|"active";
export function playerParticipation(s:SceneState,actor:string):PlayerMode{
 const own=ownedPlayerTokens(s.tokens,actor);
 if(!own.length)return "unassigned";
 if(!s.activeSceneId)return "waiting";
 if(canEditLocation(s,"player",actor,s.activeSceneId))return "active";
 return own.every(t=>t.sceneStatus==="unplaced"||!t.locationId&&!t.sceneStatus)?"unplaced":"observer";
}
export function maySelfClaim(s:Pick<State,"tokens">,actor:string){return !ownedPlayerTokens(s.tokens,actor).length;}
export function locationDeleteReason(s:Pick<State,"tokens"|"activeSceneId"|"broadcast">,id:string){
 return s.tokens.some(t=>t.locationId===id)?"Сначала перенесите токены из локации":s.activeSceneId===id?"Сначала закройте активную сцену":s.broadcast.locationId===id?"Сначала остановите показ локации":"";
}
