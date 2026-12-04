import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import sharp from "sharp";
import WebSocket from "ws";
import { createApp } from "../server/index.ts";
import type { Auth } from "../shared/model.ts";
const header = (a: Auth) => ({
  Authorization:
    "Bearer " + Buffer.from(JSON.stringify(a)).toString("base64url"),
});
test(
  "HTTP + two WebSocket clients: drafts, images, token movement, drawing, camera, reconnect, restart",
  { timeout: 15000 },
  async () => {
    const dir = mkdtempSync(tmpdir() + "/near-http-");
    let app = createApp(dir);
    const listen = async () => {
      app.server.listen(0, "127.0.0.1");
      await once(app.server, "listening");
      return "http://127.0.0.1:" + (app.server.address() as any).port;
    };
    let base = await listen();
    const sockets: WebSocket[] = [];
    const request = async (url: string, body?: any, a?: Auth) => {
      const r = await fetch(base + "/api/" + url, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...(a ? header(a) : {}),
          ...(body instanceof FormData
            ? {}
            : { "Content-Type": "application/json" }),
        },
        body:
          body === undefined
            ? undefined
            : body instanceof FormData
              ? body
              : JSON.stringify(body),
      });
      return { status: r.status, data: await r.json() };
    };
    const send = async (a: Auth, c: any) =>
      request("command", { opId: crypto.randomUUID(), sceneVersion:app.store.load(a.gameId).sceneVersion??0, ...c }, a);
    const connect = async (a: Auth) => {
      const { data } = await request("ticket", {}, a);
      const ws = new WebSocket(
        base.replace("http", "ws") + "/ws?ticket=" + data.ticket,
      );
      const messages: any[] = [];
      ws.on("message", (d) => messages.push(JSON.parse(d.toString())));
      await once(ws, "open");
      if (!messages.length) await once(ws, "message");
      sockets.push(ws);
      return { ws, messages };
    };
    try {
      const created = (await request("games", { name: "Тест" })).data,
        master = created.auth as Auth;
      const player = (
        await request("join", {
          gameId: master.gameId,
          key: created.invite,
          role: "player",
          name: "Иван",
        })
      ).data.auth as Auth;
      const screen = (
        await request("join", {
          gameId: master.gameId,
          key: created.screen,
          role: "screen",
        })
      ).data.auth as Auth;
      assert.equal(
        (
          await request(
            "command",
            { opId: crypto.randomUUID(), type: "undo" },
            screen,
          )
        ).status,
        400,
      );
      const png = await sharp({
          create: {
            width: 300,
            height: 1200,
            channels: 3,
            background: "#567867",
          },
        })
          .png()
          .toBuffer(),
        form = new FormData();
      form.append("image", new Blob([new Uint8Array(png)]), "portrait.png");
      form.append("name", "Башня");
      const l = (await request("upload", form, master)).data;
      assert.equal(l.width, 300);
      assert.equal(l.height, 1200);
      assert.equal(
        (await request("state", undefined, player)).data.locations.length,
        0,
      );
      const hidden = await fetch(base + l.image, { headers: header(player) });
      assert.equal(hidden.status, 400);
      await send(master, { ...l, type: "location.update", published: true });
      assert.equal((await request("state", undefined, player)).data.locations.length, 0);
      assert.equal((await fetch(base + l.image, { headers: header(player) })).status, 400);
      await send(master, {
        type: "display.select",
        locationId: l.id,
        camera: { x: 140, y: 500, zoom: 1 },
      });
      const p = await connect(player),
        s = await connect(screen),
        m = await connect(master);
      let result = await send(master, {
        type: "token.create",
        name: "Иван",
        color: "#abcdef",
        size: 48,
      });
      const token = result.data.patch.value;
      assert.equal((await send(player, { type: "token.claim", id: token.id })).status, 200);
      assert.equal((await send(master, { type: "token.move", id: token.id, version: 2, locationId: l.id, x: 20, y: 30 })).status, 200);
      assert.equal((await request("state", undefined, player)).data.locations[0].id, l.id);
      assert.equal((await fetch(base + l.image, { headers: header(player) })).status, 200);
      const move = {
        opId: crypto.randomUUID(),
        sceneVersion:app.store.load(master.gameId).sceneVersion,
        type: "token.move",
        id: token.id,
        version: 3,
        locationId: l.id,
        x: 100,
        y: 400,
      };
      p.ws.send(JSON.stringify(move));
      while (!p.messages.some((x) => x.type === "ack" && x.opId === move.opId))
        await once(p.ws, "message");
      while (
        !s.messages.some((x) => x.type === "snapshot" && x.state.tokens.some((t: any) => t.id === token.id && t.x === 100))
      )
        await once(s.ws, "message");
      assert.ok(
        s.messages.some((x) => x.type === "snapshot" && x.state.tokens.some((t: any) => t.id === token.id && t.x === 100)),
      );
      result = await send(player, {
        type: "mark.create",
        locationId: l.id,
        kind: "note",
        points: [70, 90],
        color: "#abcdef",
        width: 4,
        text: "Дверь",
      });
      assert.equal(result.status, 200);
      await send(master, {
        type: "camera",
        locationId: l.id,
        camera: { x: 140, y: 500, zoom: 3 },
      });
      const reconnect = await connect(screen);
      assert.equal(reconnect.messages[0].state.broadcast.camera.zoom, 3);
      assert.equal(reconnect.messages[0].state.tokens[0].x, 100);
      assert.equal(reconnect.messages[0].state.marks[0].text, "Дверь");
      assert.equal(
        (
          await send(
            { ...player, role: "master" },
            { type: "location.update", ...l, published: false },
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await send(player, {
            type: "token.move",
            id: token.id,
            version: 2,
            locationId: l.id,
            x: 10,
            y: 20,
          })
        ).status,
        400,
      );
      const draftForm = new FormData();
      draftForm.append("image", new Blob([new Uint8Array(png)]), "draft.png");
      draftForm.append("name", "Скрытый подвал");
      const draft = (await request("upload", draftForm, master)).data;
      const hiddenMove = await send(master, {
        type: "token.move",
        id: token.id,
        version: 4,
        locationId: draft.id,
        x: 20,
        y: 30,
      });
      assert.equal(hiddenMove.status, 200);
      const hiddenRevision = hiddenMove.data.patch.revision;
      for (const client of [p, s]) {
        const received = () => client.messages.find(x => x.type === "snapshot" && x.state.revision === hiddenRevision);
        while (!received()) await once(client.ws, "message");
        const state = received().state;
        if (client === s) {
          assert.deepEqual(state.locations.map((l: any) => l.id), [l.id]);
          assert.equal(state.tokens.length, 0);
        } else {
          assert.deepEqual(state.locations.map((l: any) => l.id), [l.id]);
          assert.equal(state.tokens.length, 1);
          assert.equal(state.tokens[0].sceneStatus,"other-scene");
          assert.equal(state.tokens[0].locationId,null);assert.equal(state.tokens[0].x,0);assert.equal(state.tokens[0].y,0);
          assert.equal(state.marks.length, 1);
          assert.equal(state.broadcast.locationId, null);
        }
      }
      assert.equal((await fetch(base + l.image, { headers: header(player) })).status, 200);
      assert.equal((await fetch(base + draft.image, { headers: header(player) })).status, 400);
      assert.equal((await send(player, { type: "token.move", id: token.id, version: 5, locationId: l.id, x: 100, y: 400 })).status, 400);
      assert.equal((await send(master, {
        type: "token.move", id: token.id, version: 5, locationId: l.id, x: 100, y: 400,
      })).status, 200);
      // Stop all connections and reopen the same SQLite database through a new HTTP server.
      for (const ws of sockets) ws.terminate();
      await new Promise<void>((r) => app.server.close(() => r()));
      app = createApp(dir);
      base = await listen();
      const persisted = (await request("state", undefined, master)).data;
      assert.equal(persisted.tokens[0].locationId, l.id);
      assert.equal(persisted.marks.length, 1);
      const returned = (await request("state", undefined, player)).data;
      assert.deepEqual(returned.locations.map((l: any) => l.id), [l.id]);
      assert.equal(returned.tokens[0].owner, player.participantId);
      assert.equal(returned.tokens[0].x, 100);
      assert.equal(persisted.broadcast.camera.zoom, 3);
      // A display may show a private draft, but can fetch only its selected map.
      assert.equal((await send(master, {
        type: "display.select", locationId: draft.id,
        camera: { x: 20, y: 30, zoom: 1 },
      })).status, 200);
      const displayState = (await request("state", undefined, screen)).data;
      assert.deepEqual(displayState.locations.map((l: any) => l.id), [draft.id]);
      assert.equal((await fetch(base + draft.image, { headers: header(screen) })).status, 200);
      assert.equal((await fetch(base + l.image, { headers: header(screen) })).status, 400);
      await send(master, { type: "display.stop" });
      const stopped = (await request("state", undefined, screen)).data;
      assert.equal(stopped.locations.length, 0);
      assert.equal(stopped.tokens.length, 0);
      assert.equal(stopped.marks.length, 0);
      assert.equal((await fetch(base + draft.image, { headers: header(screen) })).status, 400);

    } finally {
      for (const ws of sockets) ws.terminate();
      await new Promise<void>((r) => app.server.close(() => r()));
      rmSync(dir, { recursive: true, force: true });
    }
  },
);


test("replacement is master-only and remaps tokens, broadcast, marks and history in one revision",{timeout:15000},async()=>{
 const dir=mkdtempSync(tmpdir()+"/near-replace-"),app=createApp(dir);
 app.server.listen(0,"127.0.0.1");await once(app.server,"listening");
 const base="http://127.0.0.1:"+(app.server.address() as any).port;
 const request=async(url:string,body?:any,a?:Auth)=>{
  const response=await fetch(base+"/api/"+url,{method:body===undefined?"GET":"POST",headers:{...(a?header(a):{}),...(body instanceof FormData?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
 };
 const send=(a:Auth,c:any)=>request("command",{opId:crypto.randomUUID(),sceneVersion:app.store.load(a.gameId).sceneVersion??0,...c},a);
 const image=async(w:number,h:number)=>{
  const bytes=await sharp({create:{width:w,height:h,channels:3,background:"#567867"}}).png().toBuffer();
  const form=new FormData();form.append("image",new Blob([new Uint8Array(bytes)]),"map.png");form.append("name","Map");return form;
 };
 try{
  const game=(await request("games",{name:"Replace"})).data,master=game.auth as Auth;
  const player=(await request("join",{gameId:master.gameId,key:game.invite,role:"player",name:"Игрок"})).data.auth as Auth;
  const l=(await request("upload",await image(300,600),master)).data;
  await send(master,{type:"scene.activate",locationId:l.id});
  const token=(await send(master,{type:"token.create",name:"P",color:"#abcdef",size:40,owner:player.participantId})).data.patch.value;
  assert.equal((await send(master,{type:"token.move",id:token.id,version:token.version,locationId:l.id,x:100,y:200})).status,200);
  assert.equal((await send(player,{type:"mark.create",locationId:l.id,kind:"line",points:[20,40,40,80],color:"#abcdef",width:4})).status,200);
  await send(master,{type:"display.select",locationId:l.id,camera:{x:150,y:300,zoom:2}});
  const before=(await request("state",undefined,master)).data;
  const replacement=async(version:number)=>{
   const form=await image(600,1200);form.append("version",String(version));form.append("tokenSize",String(l.tokenSize));return form;
  };
  assert.equal((await request("upload?replace="+l.id,await replacement(l.version),player)).status,403);
  assert.equal((await request("upload?replace="+l.id,await replacement(99),master)).status,400);
  const result=await request("upload?replace="+l.id,await replacement(l.version),master);
  assert.equal(result.status,200);assert.equal(result.data.id,l.id);assert.notEqual(result.data.image,l.image);
  const after=(await request("state",undefined,master)).data;
  assert.equal(after.revision,before.revision+1);
  assert.equal(after.locations.length,1);assert.equal(after.tokens[0].x,200);assert.equal(after.tokens[0].y,400);
  assert.deepEqual(after.marks[0].points,[40,80,80,160]);
  assert.deepEqual(after.broadcast.camera,{x:300,y:600,zoom:2});
  assert.equal((await fetch(base+l.image,{headers:header(player)})).status,400);
  assert.equal((await fetch(base+result.data.image,{headers:header(player)})).status,200);
  assert.equal((await send(player,{type:"mark.create",locationId:l.id,locationImage:l.image,kind:"line",points:[20,40,40,80],color:"#abcdef",width:4})).status,400);
  assert.equal((await send(player,{type:"undo",locationId:l.id})).status,200);
  assert.equal((await send(player,{type:"redo",locationId:l.id})).status,200);
  const restored=(await request("state",undefined,player)).data;
  assert.deepEqual(restored.marks[0].points,[40,80,80,160]);
  assert.ok(restored.marks[0].version>after.marks[0].version);
 }finally{app.server.closeAllConnections();await new Promise<void>(resolve=>app.server.close(()=>resolve()));rmSync(dir,{recursive:true,force:true});}
});


test("recovery disconnects the old device and invitation rotation is independent",{timeout:15000},async()=>{
 const dir=mkdtempSync(tmpdir()+"/near-recovery-"),app=createApp(dir);
 app.server.listen(0,"127.0.0.1");await once(app.server,"listening");
 const base="http://127.0.0.1:"+(app.server.address() as any).port;
 const request=async(url:string,body?:any,a?:Auth)=>{
  const response=await fetch(base+"/api/"+url,{method:body===undefined?"GET":"POST",headers:{...(a?header(a):{}),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
 };
 let ws:WebSocket|undefined;
 try{
  const game=(await request("games",{name:"Recovery"})).data,master=game.auth as Auth;
  const player=(await request("join",{gameId:master.gameId,key:game.invite,role:"player",name:"Игрок"})).data.auth as Auth;
  const token=(await request("command",{opId:crypto.randomUUID(),type:"token.create",name:"P",color:"#abcdef",size:40,owner:player.participantId},master)).data.patch.value;
  const rotated=await request("invitations",{kind:"player"},master);
  assert.equal(rotated.status,200);assert.equal(rotated.data.screen,undefined);
  assert.equal((await request("join",{gameId:master.gameId,key:game.invite,role:"player",name:"Игрок"})).status,400);
  assert.equal((await request("join",{gameId:master.gameId,key:game.screen,role:"screen"})).status,200);
  assert.equal((await request("state",undefined,player)).status,200);
  const ticket=(await request("ticket",{},player)).data.ticket;
  const unused=(await request("ticket",{},player)).data.ticket;
  ws=new WebSocket(base.replace("http","ws")+"/ws?ticket="+ticket);await once(ws,"open");
  const closed=once(ws,"close");
  assert.equal((await request("recovery/issue",{participantId:player.participantId},player)).status,403);
  const link=await request("recovery/issue",{participantId:player.participantId},master);
  assert.equal(link.status,200);
  const recovered=await request("recovery/redeem",{gameId:master.gameId,key:link.data.key});
  assert.equal(recovered.status,200);
  const [code]=await closed;assert.equal(code,4003);
  assert.equal((await request("state",undefined,player)).status,403);
  const auth=recovered.data.auth as Auth;
  assert.equal(auth.participantId,player.participantId);
  assert.equal((await request("state",undefined,auth)).data.tokens[0].sceneStatus,"unplaced");
  assert.equal((await request("state",undefined,master)).data.tokens[0].owner,auth.participantId);
  assert.equal((await request("recovery/redeem",{gameId:master.gameId,key:link.data.key})).status,400);
  const rejected=new WebSocket(base.replace("http","ws")+"/ws?ticket="+unused);
  const [error]=await once(rejected,"error");assert.match(String(error),/401/);
 }finally{
  ws?.terminate();app.server.closeAllConnections();await new Promise<void>(resolve=>app.server.close(()=>resolve()));rmSync(dir,{recursive:true,force:true});
 }
});


test("screen presence is private to the master and revocation invalidates screen access only",{timeout:15000},async()=>{
 const dir=mkdtempSync(tmpdir()+"/near-screens-"),app=createApp(dir);
 app.server.listen(0,"127.0.0.1");await once(app.server,"listening");
 const base="http://127.0.0.1:"+(app.server.address() as any).port;
 const request=async(url:string,body?:any,a?:Auth)=>{
  const response=await fetch(base+"/api/"+url,{method:body===undefined?"GET":"POST",headers:{...(a?header(a):{}),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
 };
 const sockets:WebSocket[]=[];
 const connect=async(a:Auth)=>{
  const ticket=(await request("ticket",{},a)).data.ticket;
  const ws=new WebSocket(base.replace("http","ws")+"/ws?ticket="+ticket);
  sockets.push(ws);
  const messages:any[]=[];ws.on("message",raw=>messages.push(JSON.parse(raw.toString())));
  await once(ws,"open");if(!messages.length)await once(ws,"message");
  return {ws,messages};
 };
 try{
  const game=(await request("games",{name:"Screens"})).data,master=game.auth as Auth;
  const player=(await request("join",{gameId:master.gameId,key:game.invite,role:"player",name:"Игрок"})).data.auth as Auth;
  const joinScreen=async(key:string)=>(await request("join",{gameId:master.gameId,key,role:"screen"})).data.auth as Auth;
  const a=await joinScreen(game.screen),b=await joinScreen(game.screen);
  const m=await connect(master),p=await connect(player);
  const s1=await connect(a),s2=await connect(b);
  assert.equal((await request("state",undefined,master)).data.screenCount,2);
  assert.equal((await request("state",undefined,player)).data.screenCount,undefined);
  assert.equal((await request("state",undefined,a)).data.screenCount,undefined);
  while(!m.messages.some(x=>x.type==="presence"&&x.screenCount===2))await once(m.ws,"message");
  assert.ok(p.messages.every(x=>x.screenCount===undefined&&x.state?.screenCount===undefined));
  const originTicket=(await request("ticket",{},a)).data.ticket;
  const foreign=new WebSocket(base.replace("http","ws")+"/ws?ticket="+originTicket,{origin:"https://foreign.invalid"});
  const [originError]=await once(foreign,"error");assert.match(String(originError),/401/);
  const localTicket=(await request("ticket",{},a)).data.ticket;
  const local=new WebSocket(base.replace("http","ws")+"/ws?ticket="+localTicket,{origin:base});
  sockets.push(local);await once(local,"open");
  const localClosed=once(local,"close");local.close();await localClosed;
  const pending=(await request("ticket",{},a)).data.ticket;
  assert.equal((await request("screens/revoke",{},player)).status,403);
  const closed=[once(s1.ws,"close"),once(s2.ws,"close")];
  const revoked=await request("screens/revoke",{},master);
  assert.equal(revoked.status,200);assert.notEqual(revoked.data.screen,game.screen);
  for(const event of closed)assert.equal((await event)[0],4003);
  assert.equal((await request("state",undefined,master)).data.screenCount,0);
  assert.equal((await request("state",undefined,a)).status,403);
  assert.equal((await request("state",undefined,b)).status,403);
  assert.equal((await request("join",{gameId:master.gameId,key:game.screen,role:"screen"})).status,400);
  const rejected=new WebSocket(base.replace("http","ws")+"/ws?ticket="+pending);
  const [error]=await once(rejected,"error");assert.match(String(error),/401/);
  assert.equal((await request("state",undefined,player)).status,200);
  assert.equal((await request("join",{gameId:master.gameId,key:game.invite,role:"player",name:"Игрок"})).status,200);
  const newScreen=await joinScreen(revoked.data.screen);
  await connect(newScreen);
  assert.equal((await request("state",undefined,master)).data.screenCount,1);
 }finally{
  const closed=sockets.filter(ws=>ws.readyState!==WebSocket.CLOSED).map(ws=>{const p=once(ws,"close");ws.terminate();return p;});
  await Promise.all(closed);
  app.server.closeAllConnections();await new Promise<void>(resolve=>app.server.close(()=>resolve()));rmSync(dir,{recursive:true,force:true});
 }
});


test("master recovery closes old sockets and preserves player access",{timeout:15000},async()=>{
 const dir=mkdtempSync(tmpdir()+"/near-master-recovery-"),app=createApp(dir);
 app.server.listen(0,"127.0.0.1");await once(app.server,"listening");
 const base="http://127.0.0.1:"+(app.server.address() as any).port;
 const request=async(url:string,body?:any,a?:Auth)=>{
  const response=await fetch(base+"/api/"+url,{method:body===undefined?"GET":"POST",headers:{...(a?header(a):{}),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
 };
 let ws:WebSocket|undefined;
 try{
  const game=(await request("games",{name:"Master backup"})).data,master=game.auth as Auth;
  const player=(await request("join",{gameId:master.gameId,key:game.invite,role:"player",name:"Игрок"})).data.auth as Auth;
  const ticket=(await request("ticket",{},master)).data.ticket;
  ws=new WebSocket(base.replace("http","ws")+"/ws?ticket="+ticket);await once(ws,"open");
  const closed=once(ws,"close");
  assert.equal((await request("recovery/master/issue",{},player)).status,403);
  const backup=await request("recovery/master/issue",{},master);assert.equal(backup.status,200);
  const restored=await request("recovery/master/redeem",{gameId:master.gameId,key:backup.data.key});
  assert.equal(restored.status,200);assert.equal((await closed)[0],4003);
  assert.equal(restored.data.auth.participantId,master.participantId);
  assert.equal((await request("state",undefined,master)).status,403);
  assert.equal((await request("state",undefined,restored.data.auth)).status,200);
  assert.equal((await request("state",undefined,player)).status,200);
  assert.equal((await request("recovery/master/redeem",{gameId:master.gameId,key:backup.data.key})).status,400);
 }finally{ws?.terminate();app.server.closeAllConnections();await new Promise<void>(resolve=>app.server.close(()=>resolve()));rmSync(dir,{recursive:true,force:true});}
});
