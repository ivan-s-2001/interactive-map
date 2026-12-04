import {test} from "node:test";
import assert from "node:assert/strict";
import {parseCameras,readCameras,writeCameras,remapCamera} from "../src/map/cameraStorage.ts";
test("camera storage rejects corrupt values and preserves valid cameras",()=>{
 assert.deepEqual(parseCameras('{"a":{"x":12,"y":20,"zoom":2},"b":{"x":0,"y":0,"zoom":0},"c":null,"d":{"x":"bad","y":0,"zoom":2},"__proto__":{"x":0,"y":0,"zoom":1}}'),{a:{x:12,y:20,zoom:2}});
 assert.deepEqual(parseCameras("not json"),{});assert.deepEqual(parseCameras("[]"),{});
 assert.deepEqual(parseCameras('{"a":{"x":1e999,"y":0,"zoom":2}}'),{});
});
test("camera storage keeps games separate and tolerates blocked storage",()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
 writeCameras("a",{l:{x:1,y:2,zoom:3}},storage);
 assert.deepEqual(readCameras("b",storage),{});assert.deepEqual(readCameras("a",storage),{l:{x:1,y:2,zoom:3}});
 assert.doesNotThrow(()=>writeCameras("a",{}, {setItem:()=>{throw Error("quota");}}));
 assert.deepEqual(readCameras("a",{getItem:()=>{throw Error("blocked");}}),{});
 assert.deepEqual(remapCamera({x:10,y:20,zoom:3},{width:100,height:100},{width:200,height:50}),{x:20,y:10,zoom:3});
});
