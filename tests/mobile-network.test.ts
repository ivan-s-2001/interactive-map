import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { timedFetch, readWithDeadline } from '../src/api.ts';
import { initialDeviceCamera, fit } from '../src/map/camera.ts';
import { surfaceLayout } from '../src/ui/surfaceLayout.ts';
function worker(fetcher: typeof fetch, stored = new Map<string, Response>()) {
  const handlers: Record<string, (e: any) => void> = {};
  const timers: (() => void)[] = [];
  const cache = { match: async (r: any) => stored.get(typeof r === 'string' ? r : new URL(r.url).pathname)?.clone(), put: async (r: any, v: Response) => {stored.set(typeof r === 'string' ? r : new URL(r.url).pathname, v)}, addAll: async () => {} };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: {location:{origin:'https://test.local'}, addEventListener:(n: string, f: any)=>handlers[n]=f},
    caches: {open:async()=>cache}, fetch:fetcher, URL, Response, AbortController,
    setTimeout:(f:()=>void)=>{timers.push(f);return timers.length}, clearTimeout:()=>{},
  });
  return {timers, request:(pathname: string, mode='navigate')=>{
    let promise: Promise<Response> | undefined;
    handlers.fetch({request:{url:'https://test.local'+pathname,method:'GET',mode},respondWith:(p:Promise<Response>)=>promise=p});
    return promise;
  }};
}
test('PWA cached hashed bundle loads without waiting for a stalled VPN',async()=>{
 let calls=0;
 const w=worker((async()=>{calls++;return new Promise(()=>{})}) as typeof fetch,new Map([['/assets/test.js',new Response('bundle')]]));
 assert.equal(await (await w.request('/assets/test.js')!).text(),'bundle');assert.equal(calls,0);
});
test('PWA navigation falls back to cache when VPN stalls or server returns 503',async()=>{
 const stored=new Map([['/',new Response('cached shell')]]);
 const hanging=((_r:any,opts:any)=>new Promise((_resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('aborted'))))) as typeof fetch;
 const w=worker(hanging,stored),result=w.request('/')!;
 await new Promise(resolve=>setImmediate(resolve));w.timers[0]();
 assert.equal(await (await result).text(),'cached shell');
 const bad=worker((async()=>new Response('upstream error',{status:503})) as typeof fetch,stored);
 assert.equal(await(await bad.request('/')!).text(),'cached shell');
});
test('PWA never intercepts authenticated map images, API calls or socket requests',()=>{
 const w=worker(fetch);
 for(const path of ['/api/state','/media/private/map.webp','/ws'])assert.equal(w.request(path,'cors'),undefined);
});
test('request deadline covers a stalled response body after headers',async()=>{
 const server=createServer((_req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.write('{');});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try {await assert.rejects(timedFetch('http://127.0.0.1:'+(server.address() as any).port,{},50),/Сервер не отвечает/);}
 finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});
test('phone starts with complete map visible and panels leave most of map visible',()=>{
 for(const [width,height] of [[320,568],[390,844],[844,390]])
  for(const [mapWidth,mapHeight] of [[2560,1440],[300,1200]]){
   const l={width:mapWidth,height:mapHeight} as any;
   const c=initialDeviceCamera(l,{width,height}),scale=fit(l,{width,height})*c.zoom;
   assert.ok(mapWidth*scale<=width+.01 && mapHeight*scale<=height+.01);assert.equal(c.zoom,1);
  }
 for(const [width,height] of [[320,568],[390,844],[430,932]]){
   const viewport={x:0,y:0,width,height,keyboard:false};
   // Compact controls and map previews keep the playing area visible.
   for(const kind of ["drawer","popover","preview"] as const){
    const r=surfaceLayout(viewport,1200,null,false,false,kind);
    const reserve=kind==="drawer"?Math.min(88,height*.2):12;
    assert.ok(r.maxHeight<=height*.4+.01);
    assert.ok(r.top>=height*.6-reserve-.01);
    assert.ok(r.top+r.maxHeight<=height-reserve+.01);
    assert.ok(r.top>=12);
   }
   // Explicit modal editors can use more space; libraries have their own budget.
   const editor=surfaceLayout(viewport,1200,null,false,true);
   const library=surfaceLayout(viewport,1200,null,false,false,"library");
   assert.equal(editor.maxHeight,height-64);
   assert.equal(library.maxHeight,height);
   assert.equal(library.top,0);
   assert.equal(library.width,width);
   for(const r of [editor]){
    assert.ok(r.top>=12 && r.top+r.maxHeight<=height-12+.01);
    assert.ok(r.left>=12 && r.left+r.width<=width-12+.01);
   }
 }
});
test('boot and connection diagnostic scripts comply with self-only CSP',()=>{
 for(const file of ['index.html','public/connection.html']){
  const html=readFileSync(file,'utf8');assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/i);assert.doesNotMatch(html,/\sonclick=/i);
 }
});



test('external abort interrupts a stalled body without waiting for the deadline',async()=>{
 const server=createServer((_req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.write('{');});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const c=new AbortController();
  const pending=readWithDeadline('http://127.0.0.1:'+(server.address() as any).port,{signal:c.signal},5000, r=>r.json());
  const timer=setTimeout(()=>c.abort(),40);
  try{await assert.rejects(pending,e=>e instanceof Error && e.name==='AbortError');}
  finally{clearTimeout(timer);}
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});

import {operationId,CommandRejected,recoverCommand} from "../src/commandTransport.ts";
import {ApiError} from "../src/api.ts";
test("operation IDs work without secure-context randomUUID",()=>{
 const source={getRandomValues:crypto.getRandomValues.bind(crypto)};
 const ids=Array.from({length:100},()=>operationId(source));
 assert.equal(new Set(ids).size,100);
 for(const id of ids)assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
});
test("uncertain command transport retries exactly once with the same operation ID",async()=>{
 const id=operationId(),seen:string[]=[];
 const canRetry=(e:unknown)=>!(e instanceof CommandRejected)&&!(e instanceof ApiError&&e.status<500);
 const result=await recoverCommand(async()=>{seen.push(id);throw Error("lost ack");},async()=>{seen.push(id);return true;},canRetry,()=>true);
 assert.equal(result,true);assert.deepEqual(seen,[id,id]);
 for(const error of [new CommandRejected("already claimed"),new ApiError("forbidden",403)]){
  await assert.rejects(recoverCommand(async()=>{throw error;},async()=>{assert.fail("must not retry rejection");},canRetry,()=>true),error);
 }
 await assert.rejects(recoverCommand(async()=>{throw Error("lost");},async()=>{assert.fail("must not retry old session");},canRetry,()=>false),/lost/);
});
