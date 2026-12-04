import type {Camera,Location,Token,State,Broadcast,ProjectorMode} from "./model.ts";

export const DEFAULT_PROJECTOR_ASPECT=16/9;
export const validAspect=(n:number|undefined)=>typeof n==="number"&&Number.isFinite(n)&&n>=.2&&n<=6?n:DEFAULT_PROJECTOR_ASPECT;
export const projectorMode=(b:Broadcast):ProjectorMode=>b.mode??(b.locationId?"master":"tokens");
export const projectorEnabled=(b:Broadcast)=>b.enabled??!!b.locationId;
export const overview=(l:Location):Camera=>({x:l.width/2,y:l.height/2,zoom:1});
export const aspectFit=(l:Location,aspect:number)=>Math.min(validAspect(aspect)/l.width,1/l.height)*.92;
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

/** Keep the same world region when the master and projector have different proportions. */
export function projectMasterView(l:Location,c:Camera,sourceAspect:number,targetAspect:number):Camera{
 const a=validAspect(sourceAspect),b=validAspect(targetAspect);
 if(a===b)return {...c,zoom:Math.max(.05,Math.min(100,c.zoom))};
 return {...c,zoom:Math.max(.05,Math.min(100,c.zoom*(aspectFit(l,a)/aspectFit(l,b))*Math.min(b/a,1)))};
}
/** A single framing shared by preview and all screens; additional screens contain it. */
export function containViewport(width:number,height:number,aspect:number){
 const a=validAspect(aspect),h=Math.max(0,Math.min(height,width/a));
 return {width:h*a,height:h};
}
export function playerBounds(l:Location,tokens:Token[]){
 const players=tokens.filter(t=>t.locationId===l.id&&t.purpose==="player");
 if(!players.length)return null;
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const t of players){
  const r=((l.tokenSize??t.size*(l.tokenScale??1))*(t.sizeMultiplier??1))/2;
  left=Math.min(left,t.x-r);right=Math.max(right,t.x+r);
  top=Math.min(top,t.y-r);bottom=Math.max(bottom,t.y+r);
 }
 return {left,top,right,bottom};
}
/** Adaptive group framing: fit all player tokens with context and asymmetric zoom hysteresis. */
export function framePlayers(l:Location,tokens:Token[],aspect=DEFAULT_PROJECTOR_ASPECT,previous?:Camera):Camera{
 const b=playerBounds(l,tokens);
 if(!b)return overview(l);
 const a=validAspect(aspect),fit=aspectFit(l,a),padding=.72;
 const width=Math.max(1,b.right-b.left),height=Math.max(1,b.bottom-b.top);
 const targetZoom=Math.min(3,a*padding/(width*fit),padding/(height*fit));
 // Zoom out when the group needs more room; zoom in only after a substantial
 // reduction in its extent. Separate thresholds avoid oscillating on small moves.
 const ideal=Math.max(.05,targetZoom);
 const zoom=previous
  ? ideal<previous.zoom*.9||ideal>previous.zoom*1.3?ideal:previous.zoom
  : ideal;
 if(previous&&zoom===previous.zoom){
  const hx=a/(2*fit*zoom),hy=1/(2*fit*zoom);
  if(b.left>=previous.x-hx*.8&&b.right<=previous.x+hx*.8&&b.top>=previous.y-hy*.8&&b.bottom<=previous.y+hy*.8)return previous;
 }
 const hx=a/(2*fit*zoom),hy=1/(2*fit*zoom);
 const axis=(prior:number|undefined,lo:number,hi:number,half:number,extent:number)=>{
  const desired=prior===undefined?(lo+hi)/2:clamp(prior,hi-half*.86,lo+half*.86);
  const bounded=clamp(desired,Math.min(half,extent/2),Math.max(extent-half,extent/2));
  // Token circles can cross the map edge, so containment takes precedence over clamping to the map.
  return clamp(bounded,hi-half,lo+half);
 };
 // Recenter on the group whenever the scale changes; otherwise retain the dead zone.
 const prior=previous&&zoom===previous.zoom?previous:undefined;
 return {x:axis(prior?.x,b.left,b.right,hx,l.width),y:axis(prior?.y,b.top,b.bottom,hy,l.height),zoom};
}
export function cameraForMode(s:State,l:Location,mode:ProjectorMode,aspect=s.broadcast.aspect??DEFAULT_PROJECTOR_ASPECT,masterView?:Broadcast["masterView"]):Camera{
 return mode==="tokens"?framePlayers(l,s.tokens,aspect):mode==="master"&&masterView?projectMasterView(l,masterView.camera,masterView.aspect,aspect):overview(l);
}
export function refreshProjector(s:State,hadPlayers:boolean):Broadcast|undefined{
 const b=s.broadcast;
 if(!b.locationId||b.locked||b.mode!=="tokens")return;
 const l=s.locations.find(l=>l.id===b.locationId);if(!l)return;
 const next=framePlayers(l,s.tokens,b.aspect,hadPlayers?b.camera:undefined);
 if(next.x===b.camera.x&&next.y===b.camera.y&&next.zoom===b.camera.zoom)return;
 return {...b,camera:next};
}
