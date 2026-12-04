import type {Auth,Location,Token} from "../../shared/model";
import type {Point} from "./camera";
import {Math2} from "../vendor/owlbear-sdk/src/math/Math2";
export function canDragToken(token:Token,auth:Auth,locationId:string){
 return token.locationId===locationId&&(auth.role==="master"||auth.role==="player"&&token.owner===auth.participantId&&token.purpose!=="master");
}
/** Keep the grab offset, like the official OBR ranges interaction. */
export function grabOffset(pointer:Point,token:Point){return Math2.subtract(pointer,token);}
export function dragPosition(pointer:Point,offset:Point,location:Pick<Location,"width"|"height">):Point{
 const p=Math2.subtract(pointer,offset);
 return {x:Math.min(location.width,Math.max(0,p.x)),y:Math.min(location.height,Math.max(0,p.y))};
}
