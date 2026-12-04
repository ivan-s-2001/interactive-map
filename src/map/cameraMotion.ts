import type {Camera} from "../../shared/model";
import {Math2} from "../vendor/owlbear-sdk/src/math/Math2";
export function interpolateCamera(from:Camera,to:Camera,fraction:number):Camera{
 const t=Math.max(0,Math.min(1,fraction));
 const ease=1-(1-t)**3;
 if(t===0)return from;if(t===1)return to;
 return {...Math2.lerp(from,to,ease),
  zoom:from.zoom>0&&to.zoom>0?from.zoom*Math.exp(Math.log(to.zoom/from.zoom)*ease):to.zoom};
}
