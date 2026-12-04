import {test} from "node:test";
import assert from "node:assert/strict";
import {ResourceCache} from "../src/map/resourceCache.ts";
import {visibleBounds,intersects,markBounds,tokenVisible} from "../src/map/bounds.ts";
import type {Mark,Token,Location} from "../shared/model.ts";
test("resource cache shares pending and decoded resources and releases only after last consumer",async()=>{
  let loads=0;const disposed:string[]=[];
  const cache=new ResourceCache(async(key,signal)=>{assert.equal(signal.aborted,false);loads++;return key;},v=>disposed.push(v));
  const a=cache.acquire("identity-A:map"),b=cache.acquire("identity-A:map");
  assert.equal(await a.promise,"identity-A:map");assert.equal(await b.promise,"identity-A:map");assert.equal(loads,1);
  a.release();assert.deepEqual(disposed,[]);
  const c=cache.acquire("identity-A:map");await c.promise;assert.equal(loads,1);
  const d=cache.acquire("identity-B:map");await d.promise;assert.equal(loads,2);
  b.release();c.release();c.release();assert.deepEqual(disposed,["identity-A:map"]);
  d.release();assert.equal(disposed.length,2);
  const e=cache.acquire("identity-A:map");await e.promise;assert.equal(loads,3);e.release();
});
test("last release cancels pending requests and failure does not poison retry",async()=>{
  let aborted=false;
  const cache=new ResourceCache<string>((_key,signal)=>new Promise((_resolve,reject)=>{
    const cancel=()=>{aborted=true;reject(new Error("cancelled"));};
    if(signal.aborted)cancel();else signal.addEventListener("abort",cancel,{once:true});
  }),()=>{});
  const a=cache.acquire("map");await Promise.resolve();a.release();
  await assert.rejects(a.promise,/cancelled/);assert.equal(aborted,true);
  let attempts=0;
  const retry=new ResourceCache(async()=>{if(++attempts===1)throw Error("failed");return "ok";},()=>{});
  const first=retry.acquire("map");await assert.rejects(first.promise,/failed/);first.release();
  const second=retry.acquire("map");assert.equal(await second.promise,"ok");second.release();
});
test("late resources are disposed even if an aborted loader still completes",async()=>{
  let finish!:(s:string)=>void;const disposed:string[]=[];
  const cache=new ResourceCache<string>(()=>new Promise(resolve=>{finish=resolve;}),v=>disposed.push(v));
  const a=cache.acquire("map");await Promise.resolve();a.release();finish("late");
  await assert.rejects(a.promise);assert.deepEqual(disposed,["late"]);
});
test("viewport culling retains partially visible labels, strokes, and token edges",()=>{
  const b=visibleBounds({x:500,y:500,zoom:1},{width:200,height:200},1,0);
  assert.deepEqual(b,{left:400,right:600,top:400,bottom:600});
  const l={width:1000,height:1000,tokenSize:40} as Location;
  const t={x:390,y:500,size:40} as Token;
  assert.equal(tokenVisible(t,l,1,b),true);assert.equal(tokenVisible({...t,x:100},l,1,b),false);
  const mark={kind:"line",points:[0,500,1000,500],width:4} as Mark;
  assert.equal(intersects(markBounds(mark,1),b),true);
  assert.equal(intersects(markBounds({...mark,points:[0,0,100,100]},1),b),false);
  const note={kind:"note",points:[300,500],width:3,text:"A visible text label"} as Mark;
  assert.equal(intersects(markBounds(note,1),b),true);
});

import {ImageQueue} from "../src/map/imageQueue.ts";
test("image queue limits decoding concurrency and removes cancelled waiting jobs",async()=>{
 const q=new ImageQueue(2),starts:number[]=[],finish:(()=>void)[]=[];
 const controllers=Array.from({length:5},()=>new AbortController());
 const jobs=controllers.map((c,i)=>q.run(()=>new Promise<number>(resolve=>{starts.push(i);finish.push(()=>resolve(i));}),c.signal));
 const cancelled=assert.rejects(jobs[2],e=>e instanceof DOMException&&e.name==="AbortError");
 controllers[2].abort();await cancelled;await new Promise(r=>setImmediate(r));
 assert.deepEqual(starts,[0,1]);finish[0]();await jobs[0];await new Promise(r=>setImmediate(r));
 assert.deepEqual(starts,[0,1,3]);finish[1]();await jobs[1];await new Promise(r=>setImmediate(r));
 assert.deepEqual(starts,[0,1,3,4]);finish[2]();finish[3]();
 assert.deepEqual(await Promise.all([jobs[3],jobs[4]]),[3,4]);
});
