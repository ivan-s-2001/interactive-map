import type {Point} from "./camera";
/** Evenly spaced samples preserve both endpoints, including the latest pointer position. */
export function sampleStroke(points:number[],limit:number):number[]{
 const count=Math.floor(points.length/2);
 if(count<=limit)return points.slice(0,count*2);
 if(limit<2)return points.slice(0,Math.max(0,limit)*2);
 const result:number[]=[];
 for(let i=0;i<limit;i++){const index=Math.round(i*(count-1)/(limit-1))*2;result.push(points[index],points[index+1]);}
 return result;
}
export function extendStroke(points:number[],p:Point,free:boolean):number[]{
 if(!free)return [...points.slice(0,2),p.x,p.y];
 const next=[...points,p.x,p.y];
 return next.length>8192?sampleStroke(next,2048):next;
}
