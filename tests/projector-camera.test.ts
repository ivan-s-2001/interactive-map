import {test} from "node:test";
import assert from "node:assert/strict";
import {aspectFit,containViewport,framePlayers,overview,playerBounds,projectMasterView} from "../shared/projectorCamera.ts";
import type {Location,Token} from "../shared/model.ts";
const map:Location={id:"a",name:"Map",width:2400,height:1600,image:"",thumbnail:"",tokenSize:40,order:0,published:true,version:1};
const token=(x:number,y:number,purpose:Token["purpose"]="player",locationId="a"):Token=>({id:x+":"+y,name:"P",color:"#ffffff",size:40,owner:"p",purpose,locationId,x,y,version:1});
test("group framing contains all players for portrait, 4:3, 16:9 and ultrawide",()=>{
 for(const a of [.5625,4/3,16/9,21/9]){
  const players=[token(0,20),token(2380,1590),token(1200,900)];
  const c=framePlayers(map,players,a),b=playerBounds(map,players)!,s=aspectFit(map,a)*c.zoom;
  assert.ok(b.left>=c.x-a/(2*s)-1e-6&&b.right<=c.x+a/(2*s)+1e-6);
  assert.ok(b.top>=c.y-1/(2*s)-1e-6&&b.bottom<=c.y+1/(2*s)+1e-6);
 }
});
test("NPC and inactive players do not move the camera; small moves stay still; group framing zooms both ways",()=>{
 const a=16/9,players=[token(1000,700),token(1100,800)];
 const c=framePlayers(map,players,a);
 assert.deepEqual(framePlayers(map,[token(1005,705),players[1],token(20,30,"master"),token(2300,1500,"player","b")],a,c),c);
 const wide=framePlayers(map,[token(30,30),token(2350,1500)],a,c);
 assert.ok(wide.zoom<c.zoom);
 const close=framePlayers(map,players,a,wide);
 assert.ok(close.zoom>wide.zoom);
 assert.equal(close.zoom,c.zoom);
 assert.deepEqual(framePlayers(map,[token(50,60,"master")],a,c),overview(map));
});
test("master view is not cropped on a different aspect; other screens contain the shared frame",()=>{
 for(const a of [.5625,4/3,16/9,21/9])for(const b of [.5625,4/3,16/9,21/9]){
  const c={x:1200,y:800,zoom:2},t=projectMasterView(map,c,a,b),s=aspectFit(map,a)*c.zoom,d=aspectFit(map,b)*t.zoom;
  assert.ok(b/d>=a/s-1e-6&&1/d>=1/s-1e-6);
  const box=containViewport(1920,1080,a);assert.ok(box.width<=1920.00001&&box.height<=1080.00001);assert.ok(Math.abs(box.width/box.height-a)<1e-8);
 }
});

test("equal aspect preserves exact camera zoom",()=>{
 const camera={x:500,y:900,zoom:3};
 assert.deepEqual(projectMasterView(map,camera,16/9,16/9),camera);
});

test("adaptive framing preserves context and avoids oscillation when tokens converge or disperse",()=>{
 for(const a of [.5625,4/3,16/9,21/9]){
  let c=framePlayers(map,[token(50,50),token(2350,1550)],a);
  for(const gap of [1700,1200,800,400,200,100,50,100,200,400,800,1200,1700,2300]){
   const tokens=[token(1200-gap/2,800),token(1200+gap/2,800)];
   c=framePlayers(map,tokens,a,c);
   const b=playerBounds(map,tokens)!,s=aspectFit(map,a)*c.zoom;
   assert.ok(b.left>=c.x-a/(2*s)-1e-6&&b.right<=c.x+a/(2*s)+1e-6);
   assert.ok(b.top>=c.y-1/(2*s)-1e-6&&b.bottom<=c.y+1/(2*s)+1e-6);
   assert.ok(c.zoom<=3);
  }
  const group=[token(600,800),token(1800,800)];
  const before=framePlayers(map,group,a);
  assert.deepEqual(framePlayers(map,[token(610,800),token(1790,800)],a,before),before);
  assert.deepEqual(framePlayers(map,[token(590,800),token(1810,800)],a,before),before);
 }
});
