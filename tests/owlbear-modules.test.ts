import {test} from "node:test";
import assert from "node:assert/strict";
import {Math2,MathM} from "../src/vendor/owlbear-sdk/src/math";
import {cameraLayerTransform,toScreen,toWorld,fit} from "../src/map/camera.ts";
import type {Location} from "../shared/model.ts";

test("official SDK math maps the same world coordinates in input and rendering",()=>{
 const l={width:4000,height:2500} as Location;
 for(const v of [{width:320,height:568},{width:1440,height:900},{width:844,height:390}]){
  for(const zoom of [1,2.5,15]){
   const c={x:1700,y:1100,zoom},scale=fit(l,v)*zoom;
   const tr=cameraLayerTransform(c,v,scale);
   const p={x:1850,y:1200};
   const rendered={x:p.x*tr.scaleX+tr.x,y:p.y*tr.scaleY+tr.y};
   const screen=toScreen(p,c,l,v),world=toWorld(rendered,c,l,v);
   assert.ok(Math2.distance(rendered,screen)<1e-8);
   assert.ok(Math2.distance(world,p)<1e-8);
   assert.deepEqual(tr.scaleX,scale);
  }
 }
});
test("full upstream math modules retain vector and transformation functionality",()=>{
 assert.deepEqual(Math2.boundingBox([{x:1,y:2},{x:7,y:8}]).center,{x:4,y:5});
 assert.equal(Math2.pointInPolygon({x:2,y:2},[{x:0,y:0},{x:4,y:0},{x:4,y:4},{x:0,y:4}]),true);
 const matrix=MathM.multiply(MathM.fromPosition({x:10,y:15}),MathM.fromScale({x:2,y:3}));
 assert.deepEqual(MathM.decompose(matrix).position,{x:10,y:15});
 assert.deepEqual(MathM.decompose(matrix).scale,{x:2,y:3});
});
