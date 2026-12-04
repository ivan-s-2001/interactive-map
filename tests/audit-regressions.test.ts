import {test,type TestContext} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {once} from "node:events";
import sharp from "sharp";
import {createApp} from "../server/index.ts";
import {applySnapshot,type Auth,type State} from "../shared/model.ts";

async function fixture(t:TestContext){
  const dir=mkdtempSync(path.join(tmpdir(),"nri-audit-"));
  const app=createApp(dir);app.server.listen(0,"127.0.0.1");await once(app.server,"listening");
  const base="http://127.0.0.1:"+(app.server.address() as {port:number}).port;
  const headers=(auth:Auth)=>({Authorization:"Bearer "+Buffer.from(JSON.stringify(auth)).toString("base64url")});
  const request=async(url:string,body?:unknown,auth?:Auth)=>{
    const r=await fetch(base+"/api/"+url,{method:body===undefined?"GET":"POST",headers:{...(auth?headers(auth):{}),...(body instanceof FormData?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)});
    return {status:r.status,data:await r.json()};
  };
  const game=(await request("games",{name:"Проверка НРИ 🗺"})).data;
  const master=game.auth as Auth;
  const send=(a:Auth,c:Record<string,unknown>)=>request("command",{sceneVersion:app.store.load(a.gameId).sceneVersion??0,opId:crypto.randomUUID(),...c},a);
  const join=async(name:string)=>(await request("join",{gameId:master.gameId,key:game.invite,role:"player",name})).data.auth as Auth;
  const upload=async(bytes:Uint8Array,name="Карта")=>{
    const form=new FormData();form.append("name",name);form.append("image",new Blob([new Uint8Array(bytes)]),"image.jpg");return request("upload",form,master);
  };
  const map=async(name:string)=>(await upload(await sharp({create:{width:400,height:300,channels:3,background:"#637d67"}}).png().toBuffer(),name)).data;
  t.after(async()=>{
    for(const ws of app.wss.clients)ws.terminate();
    app.server.closeAllConnections();await new Promise<void>(resolve=>app.server.close(()=>resolve()));
    assert.ok(path.basename(dir).startsWith("nri-audit-"));rmSync(dir,{recursive:true,force:true});
  });
  return {app,base,headers,request,game,master,send,join,upload,map};
}

test("join requires a real name; identities, roles and room secrets cannot be forged",async t=>{
  const f=await fixture(t);
  for(const name of ["","   ","x".repeat(81)])assert.equal((await f.request("games",{name})).status,400);
  for(const name of [undefined,"","   ","x".repeat(41)]){
    assert.equal((await f.request("join",{gameId:f.master.gameId,key:f.game.invite,role:"player",name})).status,400);
  }
  const p=await f.join("  Ирина 🐺  ");
  const state=(await f.request("state",undefined,p)).data;
  assert.equal(state.participants.find((x:{id:string})=>x.id===p.participantId).name,"Ирина 🐺");
  assert.equal((await f.request("state")).status,403);
  assert.equal((await f.request("state",undefined,{...p,participantId:f.master.participantId})).status,403);
  assert.equal((await f.send({...p,role:"master"},{type:"scene.activate",locationId:null})).status,400);
  const another=(await f.request("games",{name:"Другой стол"})).data.auth as Auth;
  assert.equal((await f.request("state",undefined,{...p,gameId:another.gameId})).status,403);
  assert.equal((await f.request("join",{gameId:f.master.gameId,key:f.game.screen,role:"player",name:"Подмена"})).status,400);
  assert.equal(JSON.stringify(state).includes(f.master.secret),false);
});

test("one shared scene, multiple owned tokens, observers, secret media and A-B-A stale commands",async t=>{
  const f=await fixture(t),p=await f.join("Игрок"),observer=await f.join("Наблюдатель");
  const a=await f.map("Деревня"),b=await f.map("Дом");
  const tokens=[];
  for(const [name,location] of [["Персонаж",a],["Собака",a],["Фамильяр",b]] as const){
    const token=(await f.send(f.master,{type:"token.create",name,color:"#32856e",size:40,owner:p.participantId})).data.patch.value;
    await f.send(f.master,{type:"token.move",id:token.id,version:token.version,locationId:location.id,x:100,y:120});tokens.push(token);
  }
  assert.equal((await f.request("state",undefined,p)).data.locations.length,0);
  await f.send(f.master,{type:"scene.activate",locationId:a.id});
  const state=(await f.request("state",undefined,p)).data;
  assert.equal(state.tokens.filter((t:{sceneStatus?:string})=>!t.sceneStatus).length,2);
  const inactive=state.tokens.find((t:{sceneStatus?:string})=>t.sceneStatus==="other-scene");
  assert.equal(inactive.name,"Фамильяр");assert.equal(inactive.locationId,null);assert.equal(inactive.x,0);assert.equal(inactive.y,0);
  assert.deepEqual(state.locations.map((l:{id:string})=>l.id),[a.id]);
  const watch=(await f.request("state",undefined,observer)).data;
  assert.equal(watch.activeSceneId,a.id);assert.equal(watch.tokens.length,2);
  assert.equal((await fetch(f.base+b.image,{headers:f.headers(p)})).status,400);
  assert.equal((await f.send(observer,{type:"mark.create",locationId:a.id,kind:"note",points:[10,20],text:"Нет права",color:"#abcdef",width:4})).status,400);
  for(const token of state.tokens.filter((t:{sceneStatus?:string})=>!t.sceneStatus)){
    assert.equal((await f.send(p,{type:"token.move",id:token.id,version:token.version,locationId:a.id,x:150,y:160})).status,200);
  }
  const old=(await f.request("state",undefined,p)).data;
  const stale={sceneVersion:old.sceneVersion,type:"token.move",id:old.tokens[0].id,version:old.tokens[0].version,locationId:a.id,x:220,y:230};
  await f.send(f.master,{type:"scene.activate",locationId:b.id});
  assert.deepEqual((await f.request("state",undefined,p)).data.tokens.filter((x:{sceneStatus?:string})=>!x.sceneStatus).map((x:{name:string})=>x.name),["Фамильяр"]);
  await f.send(f.master,{type:"scene.activate",locationId:a.id});
  assert.equal((await f.send(p,stale)).status,400);
  const after=(await f.request("state",undefined,p)).data;
  assert.equal(after.tokens.find((x:{id:string})=>x.id===stale.id).x,150);
  assert.equal(f.app.store.load(f.master.gameId).tokens.length,3);
  assert.equal((await f.send(f.master,{type:"delete",collection:"locations",id:a.id,version:a.version})).status,400);
  const screen=(await f.request("join",{gameId:f.master.gameId,key:f.game.screen,role:"screen"})).data.auth as Auth;
  await f.send(f.master,{type:"display.select",locationId:a.id,camera:{x:200,y:150,zoom:1}});
  await f.send(f.master,{type:"scene.activate",locationId:b.id});
  assert.equal((await f.request("state",undefined,screen)).data.broadcast.locationId,b.id);
  await f.send(f.master,{type:"scene.activate",locationId:null});
  assert.equal((await f.request("state",undefined,p)).data.locations.length,0);
  assert.equal((await f.request("state",undefined,screen)).data.locations.length,0);
});

test("recovery belongs to the player identity and survives deletion of individual tokens",async t=>{
  const f=await fixture(t),p=await f.join("Ирина");
  const tokens=[];
  for(const name of ["Герой","Спутник"]){tokens.push((await f.send(f.master,{type:"token.create",name,color:"#abcdef",size:40,owner:p.participantId})).data.patch.value);}
  const link=(await f.request("recovery/issue",{participantId:p.participantId},f.master)).data;
  await f.send(f.master,{type:"delete",collection:"tokens",id:tokens[0].id,version:tokens[0].version});
  const restored=await f.request("recovery/redeem",{gameId:p.gameId,key:link.key});assert.equal(restored.status,200);
  assert.equal(restored.data.auth.participantId,p.participantId);
  assert.equal((await f.request("state",undefined,p)).status,403);
  assert.equal(f.app.store.load(p.gameId).tokens[0].owner,p.participantId);
  await f.send(f.master,{type:"delete",collection:"tokens",id:tokens[1].id,version:tokens[1].version});
  assert.equal((await f.request("recovery/issue",{participantId:p.participantId},f.master)).status,200);
});

test("EXIF orientation is applied consistently to map coordinates, previews and thumbnails",async t=>{
  const f=await fixture(t);
  const pixels=Buffer.alloc(40*20*3);
  for(let y=0;y<20;y++)for(let x=0;x<40;x++){const i=(y*40+x)*3;pixels[i]=x<20?255:0;pixels[i+2]=x<20?0:255;}
  const bytes=await sharp(pixels,{raw:{width:40,height:20,channels:3}}).jpeg({quality:100}).withMetadata({orientation:6}).toBuffer();
  const result=await f.upload(bytes,"Фото с телефона");assert.equal(result.status,200);
  const l=result.data;assert.equal(l.width,20);assert.equal(l.height,40);
  for(const url of [l.image,l.thumbnail]){
    const image=Buffer.from(await (await fetch(f.base+url,{headers:f.headers(f.master)})).arrayBuffer());
    const meta=await sharp(image).metadata();assert.equal(meta.width,20);assert.equal(meta.height,40);
    const top=await sharp(image).extract({left:2,top:2,width:1,height:1}).raw().toBuffer();
    const bottom=await sharp(image).extract({left:2,top:36,width:1,height:1}).raw().toBuffer();
    assert.ok(top[0]>top[2]);assert.ok(bottom[2]>bottom[0]);
  }
  const count=f.app.store.load(f.master.gameId).locations.length;
  assert.equal((await f.upload(new TextEncoder().encode('<script>alert(1)</script>'))).status,400);
  assert.equal(f.app.store.load(f.master.gameId).locations.length,count);
});

test("delayed snapshots cannot replace a newer scene or object position",()=>{
  const recent={id:"room",revision:8,activeSceneId:"b",tokens:[{id:"t",x:200}]} as State;
  const old={...recent,revision:7,activeSceneId:"a",tokens:[{id:"t",x:10}]} as State;
  assert.equal(applySnapshot(recent,old),recent);
  assert.equal(applySnapshot(null,old),old);
  assert.equal(applySnapshot(old,recent),recent);
});

test("player can upload only an owned active token image and cannot create or administer assets",async t=>{
  const f=await fixture(t),p=await f.join("Игрок"),observer=await f.join("Наблюдатель");
  const l=await f.map("Карта");
  const token=(await f.send(f.master,{type:"token.create",name:"Герой",owner:p.participantId,color:"#abcdef",size:40})).data.patch.value;
  await f.send(f.master,{type:"token.move",id:token.id,version:token.version,locationId:l.id,x:100,y:120});
  await f.send(f.master,{type:"scene.activate",locationId:l.id});
  const bytes=await sharp({create:{width:24,height:24,channels:3,background:"#f08040"}}).png().toBuffer();
  const file=()=>{const f=new FormData();f.append("image",new Blob([new Uint8Array(bytes)]),"avatar.png");return f;};
  assert.equal((await f.request("upload?kind=token",file(),observer)).status,403);
  assert.equal((await f.request("upload",file(),p)).status,403);
  assert.equal((await f.send(p,{type:"token.create",name:"Запрещено",color:"#abcdef",size:40})).status,400);
  const uploaded=await f.request("upload?kind=token",file(),p);assert.equal(uploaded.status,200);
  const own=(await f.request("state",undefined,p)).data.tokens.find((x:{id:string})=>x.id===token.id);
  const appearance={type:"token.appearance",id:token.id,appearanceVersion:own.appearanceVersion,name:own.name,color:own.color,image:uploaded.data.image};
  assert.equal((await f.send(p,{...appearance,owner:observer.participantId})).status,400);
  assert.equal((await f.send(p,appearance)).status,200);
  assert.equal(f.app.store.load(f.master.gameId).tokens[0].owner,p.participantId);
  await f.send(f.master,{type:"scene.activate",locationId:null});
  assert.equal((await f.request("upload?kind=token",file(),p)).status,403);
});

test("legacy shared-screen migration is repeatable and does not duplicate or move tokens",async t=>{
  const f=await fixture(t),p=await f.join("Игрок"),l=await f.map("Старая карта");
  await f.send(f.master,{type:"token.create",name:"Герой",owner:p.participantId,color:"#abcdef",size:40});
  const legacy=f.app.store.load(f.master.gameId);delete legacy.activeSceneId;delete legacy.sceneVersion;
  legacy.broadcast={locationId:l.id,camera:{x:200,y:150,zoom:1}};
  f.app.store.save(legacy);
  const first=f.app.store.load(legacy.id),second=f.app.store.load(legacy.id);
  assert.deepEqual(first,second);assert.equal(first.activeSceneId,l.id);assert.equal(first.sceneVersion,0);
  assert.deepEqual(first.tokens,legacy.tokens);
  await f.send(f.master,{type:"scene.activate",locationId:l.id});
  const saved=f.app.store.load(legacy.id);assert.equal(saved.sceneVersion,0);assert.deepEqual(saved.tokens,legacy.tokens);
});

test("concurrent actors do not share operation ids and repeated payloads cannot mutate twice",async t=>{
  const f=await fixture(t),players=await Promise.all([f.join("Первый"),f.join("Второй")]),l=await f.map("Карта");
  for(const p of players){
    const token=(await f.send(f.master,{type:"token.create",name:"Герой",owner:p.participantId,color:"#abcdef",size:40})).data.patch.value;
    await f.send(f.master,{type:"token.move",id:token.id,version:token.version,locationId:l.id,x:100,y:100});
  }
  await f.send(f.master,{type:"scene.activate",locationId:l.id});
  const opId=crypto.randomUUID(),command={opId,type:"mark.create",locationId:l.id,kind:"note",points:[10,20],text:"Пометка",color:"#abcdef",width:4};
  const responses=await Promise.all(players.map(p=>f.send(p,command)));
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  const before=f.app.store.load(f.master.gameId);assert.equal(before.marks.length,2);
  assert.equal(new Set(before.marks.map(m=>m.owner)).size,2);
  const duplicate=await f.send(players[0],{...command,text:"Другой payload"});
  assert.equal(duplicate.data.duplicate,true);assert.deepEqual(f.app.store.load(f.master.gameId),before);
  const own=before.tokens.find(t=>t.owner===players[0].participantId)!;
  const moves=await Promise.all([150,200].map(x=>f.send(players[0],{type:"token.move",id:own.id,version:own.version,locationId:l.id,x,y:100})));
  assert.deepEqual(moves.map(r=>r.status).sort(),[200,400]);
});

test("master revokes one player, preserves map and marks, frees tokens and invalidates recovery",async t=>{
 const f=await fixture(t),p=await f.join("Первый"),other=await f.join("Второй"),l=await f.map("Карта");
 const token=(await f.send(f.master,{type:"token.create",name:"Герой",owner:p.participantId,color:"#abcdef",size:40})).data.patch.value;
 await f.send(f.master,{type:"token.move",id:token.id,version:token.version,locationId:l.id,x:100,y:100});
 await f.send(f.master,{type:"scene.activate",locationId:l.id});
 await f.send(p,{type:"mark.create",locationId:l.id,kind:"note",points:[10,20],text:"Пометка",color:"#abcdef",width:4});
 const recovery=await f.request("recovery/issue",{participantId:p.participantId},f.master);
 assert.equal(recovery.status,200);
 const payload={participantId:p.participantId,kind:"player"};
 assert.equal((await f.request("participants/revoke",payload,other)).status,403);
 assert.equal((await f.request("participants/revoke",payload,f.master)).status,200);
 assert.equal((await f.request("state",undefined,p)).status,403);
 assert.equal((await f.request("state",undefined,other)).status,200);
 assert.notEqual((await f.request("recovery/redeem",{gameId:p.gameId,key:recovery.data.key})).status,200);
 const s=f.app.store.load(f.master.gameId),freed=s.tokens.find(t=>t.id===token.id)!;
 assert.equal(freed.owner,null);assert.equal(freed.locationId,l.id);assert.equal(freed.x,100);assert.equal(s.marks.length,1);assert.ok(!s.participants.some(x=>x.id===p.participantId));
});
test("individual screen revocation leaves other display sessions and invitation valid",async t=>{
 const f=await fixture(t),join=async()=>((await f.request("join",{gameId:f.master.gameId,key:f.game.screen,role:"screen"})).data.auth as Auth);
 const a=await join(),b=await join(),payload={participantId:a.participantId,kind:"screen"};
 const master=(await f.request("state",undefined,f.master)).data;
 assert.equal(master.screens.length,2);assert.ok(master.screens.every((s:any)=>!("secret" in s)));
 assert.equal((await f.request("state",undefined,a)).data.screens,undefined);
 assert.equal((await f.request("participants/revoke",payload,a)).status,403);
 assert.equal((await f.request("participants/revoke",payload,f.master)).status,200);
 assert.equal((await f.request("state",undefined,a)).status,403);
 assert.equal((await f.request("state",undefined,b)).status,200);
 assert.ok(await join());
});
