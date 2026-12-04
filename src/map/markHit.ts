import type { Mark } from "../../shared/model";
import { markScreenWidth } from "../../shared/model";
import type { Point } from "./camera";

export function noteWidth(mark: Mark) {
  return Math.min(290, Math.max(50, ((mark.icon ? mark.icon + " " : "") + (mark.text ?? "")).length * 8 + 36));
}
export function markHit(m: Mark, w: Point, scale: number, tolerance = 14) {
  const pts=m.points, margin=(tolerance+markScreenWidth(m,scale)/2)/scale;
  if (m.kind==="note") {
    const dx=(w.x-pts[0])*scale,dy=(w.y-pts[1])*scale;
    return Math.hypot(dx,dy)<=tolerance+7 ||
      (dx>=12-tolerance && dx<=12+noteWidth(m)+tolerance && Math.abs(dy)<=18+tolerance);
  }
  if(m.kind==="circle" || m.kind==="rect") {
    const x1=Math.min(pts[0],pts[2]),x2=Math.max(pts[0],pts[2]),y1=Math.min(pts[1],pts[3]),y2=Math.max(pts[1],pts[3]);
    if(m.kind==="rect") return w.x>=x1-margin && w.x<=x2+margin && w.y>=y1-margin && w.y<=y2+margin &&
      Math.min(Math.abs(w.x-x1),Math.abs(w.x-x2),Math.abs(w.y-y1),Math.abs(w.y-y2))<=margin;
    const rx=(x2-x1)/2,ry=(y2-y1)/2;
    if(rx>0 && ry>0) return Math.abs(Math.hypot((w.x-(x1+x2)/2)/rx,(w.y-(y1+y2)/2)/ry)-1)<=margin/Math.min(rx,ry);
  }
  for(let i=2;i<pts.length;i+=2){
    const ax=pts[i-2],ay=pts[i-1],dx=pts[i]-ax,dy=pts[i+1]-ay;
    const t=Math.max(0,Math.min(1,((w.x-ax)*dx+(w.y-ay)*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(w.x-ax-t*dx,w.y-ay-t*dy)<=margin) return true;
  }
  return false;
}
export function eraseHits(marks: Mark[], from: Point, to: Point, scale: number, actor: string, master: boolean) {
  const steps=Math.max(1,Math.min(512,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)*scale/8)));
  return marks.filter(m=>(master || m.owner===actor) &&
    Array.from({length:steps+1},(_,i)=>i/steps).some(t=>markHit(m,{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t},scale,9)));
}
