import type { Camera, Location, Mark, Token } from "../../shared/model";
import { markScreenWidth } from "../../shared/model";
import { tokenVisualRadius } from "./tokenSize";
import { noteWidth } from "./markHit";
export type Bounds={left:number;top:number;right:number;bottom:number};
export function visibleBounds(c:Camera,viewport:{width:number;height:number},scale:number,padding=64):Bounds{
  return {left:c.x-(viewport.width/2+padding)/scale,right:c.x+(viewport.width/2+padding)/scale,
    top:c.y-(viewport.height/2+padding)/scale,bottom:c.y+(viewport.height/2+padding)/scale};
}
export function intersects(a:Bounds,b:Bounds){
  return a.left<=b.right && a.right>=b.left && a.top<=b.bottom && a.bottom>=b.top;
}
export function tokenVisible(t:Token,l:Location,scale:number,b:Bounds){
  const r=(tokenVisualRadius(t,l,scale)+14)/scale;
  return intersects(b,{left:t.x-r,right:t.x+r,top:t.y-r,bottom:t.y+r});
}
const geometry=new WeakMap<Mark,Bounds>();
export function markBounds(m:Mark,scale:number):Bounds{
  const [x,y]=m.points;
  if(m.kind==="note")return {left:x-9/scale,right:x+(12+noteWidth(m))/scale,top:y-18/scale,bottom:y+18/scale};
  let b=geometry.get(m);
  if(!b){b={left:x,right:x,top:y,bottom:y};for(let i=2;i<m.points.length;i+=2){
    b.left=Math.min(b.left,m.points[i]);b.right=Math.max(b.right,m.points[i]);
    b.top=Math.min(b.top,m.points[i+1]);b.bottom=Math.max(b.bottom,m.points[i+1]);
  }geometry.set(m,b);}
  const margin=(markScreenWidth(m,scale)/2+(m.kind==="arrow"?24:2))/scale;
  return {left:b.left-margin,right:b.right+margin,top:b.top-margin,bottom:b.bottom+margin};
}
