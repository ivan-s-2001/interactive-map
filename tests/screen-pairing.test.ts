import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {Store} from "../server/store.ts";
import {ScreenPairing} from "../server/screenPairing.ts";
test("pairing requires master approval, separates code from secret, and expires",()=>{
 const dir=mkdtempSync(tmpdir()+"/projector-"),s=new Store(dir),id=crypto.randomUUID();
 try{
  const master=s.identity(id,"master"),player=s.identity(id,"player"),pairs=new ScreenPairing(),now=Date.now();
  const p=pairs.create(now);
  assert.match(p.code,/^\d{6}$/);
  assert.equal(pairs.poll(p.code,now).status,"expired");
  assert.equal(pairs.poll(p.key,now).status,"waiting");
  assert.throws(()=>pairs.approve(s,player,p.code,now),/Нет доступа/);
  pairs.approve(s,master,p.code,now);
  const result=pairs.poll(p.key,now);
  assert.equal(result.status,"connected");
  if(result.status==="connected"){assert.equal(s.authenticate(result.auth),"screen");assert.equal(result.auth.gameId,id);}
  assert.throws(()=>pairs.approve(s,master,p.code,now),/уже использован/);
  const q=pairs.create(now);
  assert.equal(pairs.poll(q.key,now+300001).status,"expired");
  pairs.revoke(id);
  assert.equal(pairs.poll(p.key,now).status,"expired");
 }finally{s.db.close();rmSync(dir,{recursive:true,force:true});}
});
