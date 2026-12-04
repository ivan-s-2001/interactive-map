import {test} from "node:test";
import assert from "node:assert/strict";
import {extendStroke,sampleStroke} from "../src/map/strokeGeometry.ts";
test("stroke decimation preserves both endpoints and coordinate pairs",()=>{
 const points=Array.from({length:5000},(_,i)=>[i,-i]).flat();
 const sampled=sampleStroke(points,512);
 assert.equal(sampled.length,1024);assert.deepEqual(sampled.slice(0,2),points.slice(0,2));assert.deepEqual(sampled.slice(-2),points.slice(-2));
 for(let i=0;i<sampled.length;i+=2)assert.ok(sampled[i]===-sampled[i+1]);
 const next=extendStroke(points,{x:5000,y:-5000},true);
 assert.ok(next.length<=8192);assert.deepEqual(next.slice(-2),[5000,-5000]);
});
test("shape preview keeps only its origin and current endpoint",()=>{
 assert.deepEqual(extendStroke([1,2,3,4],{x:5,y:6},false),[1,2,5,6]);
});
