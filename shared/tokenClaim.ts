import type {State,Token,ClaimableToken} from "./model.ts";
/** A token can be selected before the first scene, or while it is in the public scene. */
export function canClaimToken(t:Token,activeSceneId:State["activeSceneId"]):boolean{
 return t.purpose==="player"&&!t.owner&&(!t.locationId||t.locationId===activeSceneId);
}
export function claimOptions(s:State):ClaimableToken[]{
 return s.tokens.filter(t=>canClaimToken(t,s.activeSceneId)).map(({id,name,color,image})=>({id,name,color,...(image?{image}:{})}));
}
