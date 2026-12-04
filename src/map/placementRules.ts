import type {Token,State} from "../../shared/model";
import type {Tool} from "./MapCanvas";
export function groupCandidates(tokens:Token[],targetId:string){return tokens.filter(t=>t.purpose==="player"&&t.locationId!==targetId);}
export function canPlaceToken(snapshot:Token,current:Token|undefined,master:boolean,actor:string|undefined,targetId:string){
 return !!current&&(current.positionVersion??0)===(snapshot.positionVersion??0)&&(master||current.owner===actor&&current.locationId===targetId);
}
export function placementConflict(tool:Tool,state:Pick<State,"tokens"|"marks">,master:boolean,actor:string|undefined,locationId:string|undefined):boolean{
 if(tool.kind==="move")return !locationId||!canPlaceToken(tool.token,state.tokens.find(t=>t.id===tool.token.id),master,actor,locationId);
 if(tool.kind==="groupMove")return !master||locationId!==tool.locationId||tool.tokens.some(t=>{const current=state.tokens.find(x=>x.id===t.id);return current?.purpose!=="player"||!canPlaceToken(t,current,true,actor,tool.locationId);});
 if(tool.kind==="markMove")return !state.marks.some(m=>m.id===tool.mark.id&&m.version===tool.mark.version&&m.locationId===locationId&&(master||m.owner===actor));
 return false;
}
