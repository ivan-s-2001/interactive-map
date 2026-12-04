import type {Location,Mark,State} from "../shared/model.ts";
export function remapMark(mark:Mark,sx:number,sy:number):Mark{
 return {...mark,points:mark.points.map((n,i)=>n*(i%2?sy:sx)),
   worldWidth:mark.worldWidth===undefined?undefined:mark.worldWidth*Math.min(sx,sy)};
}
export function replaceLocationImage(s:State,old:Location,asset:Pick<Location,"image"|"thumbnail"|"width"|"height">,name:string,tokenSize:number){
 const sx=asset.width/old.width,sy=asset.height/old.height;
 const next={...old,...asset,name,tokenSize:Math.max(4,Math.min(1000,tokenSize*Math.min(sx,sy))),version:old.version+1};
 s.locations=s.locations.map(l=>l.id===old.id?next:l);
 s.tokens=s.tokens.map(t=>t.locationId===old.id?{...t,x:t.x*sx,y:t.y*sy,version:t.version+1,positionVersion:(t.positionVersion??0)+1}:t);
 s.marks=s.marks.map(m=>m.locationId===old.id?{...remapMark(m,sx,sy),version:m.version+1}:m);
 if(s.broadcast.locationId===old.id)s.broadcast={...s.broadcast,camera:{...s.broadcast.camera,x:s.broadcast.camera.x*sx,y:s.broadcast.camera.y*sy}};
 return {next,sx,sy};
}
