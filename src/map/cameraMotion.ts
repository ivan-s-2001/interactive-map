import type {Camera} from "../../shared/model";
export function interpolateCamera(from:Camera,to:Camera,fraction:number):Camera{
 const t=Math.max(0,Math.min(1,fraction));
 const ease=1-(1-t)**3;
 if(t===0)return from;if(t===1)return to;
 return {x:from.x+(to.x-from.x)*ease,y:from.y+(to.y-from.y)*ease,
  zoom:from.zoom>0&&to.zoom>0?from.zoom*Math.exp(Math.log(to.zoom/from.zoom)*ease):to.zoom};
}
