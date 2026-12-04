import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, mkdir, writeFile, utimes, rm, readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {UploadGate,folderBytes,uploadLimit} from "../server/uploadLimits.ts";
import {inspectAssets,quarantineAssets} from "../server/assetMaintenance.ts";
import type {State} from "../shared/model.ts";
test("upload admission limits per-game and global work and safely releases leases",()=>{
 const gate=new UploadGate(2);
 const a=gate.acquire("a"),b=gate.acquire("b");
 assert.throws(()=>gate.acquire("a"),/обрабатывает/);
 assert.throws(()=>gate.acquire("c"),/обрабатывает/);
 a();a();const c=gate.acquire("c");
 assert.throws(()=>gate.acquire("a"),/обрабатывает/);
 b();c();gate.acquire("a")();
 assert.equal(uploadLimit(undefined),1024*1024*1024);
 assert.equal(uploadLimit("64"),64*1024*1024);
 assert.equal(uploadLimit("invalid"),1024*1024*1024);
});
test("asset inspection retains referenced and recent files and quarantines only old unreferenced assets",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"near-assets-"));
 try{
  const game=crypto.randomUUID(),used=crypto.randomUUID(),old=crypto.randomUUID(),recent=crypto.randomUUID();
  const folder=path.join(dir,"images",game);await mkdir(folder,{recursive:true});
  for(const id of [used,old,recent])for(const ext of [".original",".webp","-thumb.webp"]){
   const f=path.join(folder,id+ext);await writeFile(f,"test");
   if(id!==recent)await utimes(f,new Date(1000),new Date(1000));
  }
  assert.equal(await folderBytes(folder),36);
  const state={id:game,locations:[{image:"/media/"+game+"/"+used+".webp",thumbnail:"/media/"+game+"/"+used+"-thumb.webp"}],tokens:[]} as unknown as State;
  const candidates=await inspectAssets(dir,[state],Date.now(),3600000);
  assert.deepEqual(candidates.map(c=>c.asset),[old]);assert.equal(candidates[0].bytes,12);
  await quarantineAssets(dir,candidates,"test");
  assert.equal((await readdir(folder)).length,6);
  assert.equal((await readdir(path.join(dir,"quarantine","test",game))).length,3);
  assert.equal(await folderBytes(folder),24);
 }finally{await rm(dir,{recursive:true,force:true});}
});
