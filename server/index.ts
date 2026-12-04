import express from "express";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import multer from "multer";
import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { Store, secret, hash } from "./store.ts";
import { execute } from "./commands.ts";
import type { Auth, State, Role, Patch } from "../shared/model.ts";
import { defaultTokenDiameter, type LiveEvent } from "../shared/model.ts";
import {canEditLocation} from "../shared/permissions.ts";
import { canSeeLive, liveEvent } from "./live.ts";
import { replaceLocationImage } from "./locationGeometry.ts";
import { remapLocationHistory } from "./markHistory.ts";
import { issueRecovery,redeemRecovery,issueMasterRecovery,redeemMasterRecovery } from "./recovery.ts";
import {UploadGate,folderBytes,uploadLimit} from "./uploadLimits.ts";
import {cameraForMode} from "../shared/projectorCamera.ts";
import {revokeParticipant} from "./participantAccess.ts";
import {ScreenPairing} from "./screenPairing.ts";
export function createApp(dir = process.env.DATA_DIR ?? "data", webDir = path.resolve("dist")) {
  const store = new Store(dir),
    app = express(),
    server = createServer(app),
    wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
  // The first active screen defines framing. Others preserve the same region with letterboxing.
  const screenViewports=new Map<string,{actor:string;until:number}>();
  const pairing=new ScreenPairing();
  const clients = new Map<
    WebSocket,
    { auth: Auth; role: Role; alive: boolean; connectionId: string; stroke?: {locationId:string;expires:number} }
  >();
  const tickets = new Map<
    string,
    { auth: Auth; role: Role; expires: number }
  >();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "150kb" }));
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; script-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors 'self'; object-src 'none'",
    );
    if (
      req.headers.origin &&
      req.headers.origin !== `${req.protocol}://${req.headers.host}` &&
      req.headers.origin !== process.env.PUBLIC_ORIGIN
    )
      return res.status(403).json({ error: "Недопустимый источник" });
    next();
  });
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
  const limits = new Map<string, { count: number; until: number }>();
  app.use("/api", (req, res, next) => {
    const key = req.ip ?? "unknown";
    let l = limits.get(key);
    if (!l || l.until < Date.now()) {
      l = { count: 0, until: Date.now() + 60000 };
      limits.set(key, l);
    }
    if (++l.count > 240)
      return res
        .status(429)
        .json({ error: "Слишком много запросов. Подождите минуту" });
    next();
  });
  const wrap = (fn: any) => (req: any, res: any, next: any) =>
    Promise.resolve()
      .then(() => fn(req, res))
      .catch(next);
  const auth = (req: any) => {
    const h = req.headers.authorization;
    if (typeof h !== "string" || !h.startsWith("Bearer "))
      throw Error("Нет доступа");
    const a = JSON.parse(
      Buffer.from(h.slice(7), "base64url").toString(),
    ) as Auth;
    const role = store.authenticate(a);
    return { a, role };
  };
  const screenCount=(gameId:string)=>[...clients].filter(([ws,c])=>c.auth.gameId===gameId&&c.role==="screen"&&ws.readyState===WebSocket.OPEN).length;
  const screenList=(gameId:string)=>{
    const online=new Set([...clients].filter(([ws,c])=>c.auth.gameId===gameId&&c.role==="screen"&&ws.readyState===WebSocket.OPEN).map(([,c])=>c.auth.participantId));
    const rows=store.db.prepare("SELECT id FROM identities WHERE game=? AND role='screen' ORDER BY rowid").all(gameId) as {id:string}[];
    return rows.map(({id})=>({id,online:online.has(id)}));
  };
  const sharedState=(gameId:string)=>{
    const state=store.load(gameId);
    const online=new Set([...clients].filter(([ws,c])=>c.auth.gameId===gameId&&ws.readyState===WebSocket.OPEN).map(([,c])=>c.auth.participantId));
    return {...state,participants:state.participants.map(p=>({...p,online:online.has(p.id)}))};
  };
  const viewFor=(a:Auth,role:Role,source:State=sharedState(a.gameId),screens=screenCount(a.gameId))=>{
    const state=store.view(source,role,a.participantId);
    return role==="master"?{...state,screenCount:screens,screens:screenList(a.gameId)}:state;
  };
  // Permanent state is never silently dropped. Slow peers reconnect to a fresh snapshot.
  const sendState=(ws:WebSocket,data:string)=>{
    if(ws.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>4*1024*1024){ws.terminate();return;}
    ws.send(data);
  };
  const snapshot = (ws: WebSocket,source?:State,screens?:number) => {
    const c = clients.get(ws);
    if(!c)return;
    sendState(ws,
      JSON.stringify({
        type: "snapshot",
        state: viewFor(c.auth,c.role,source,screens),
      }),
    );
  };
  const relayLive = (gameId:string, state:State, event:LiveEvent, source?:WebSocket) => {
    const payload=JSON.stringify(event);
    for(const [ws,c] of clients){
      if(ws===source || c.auth.gameId!==gameId || ws.readyState!==WebSocket.OPEN || ws.bufferedAmount>256*1024) continue;
      if(canSeeLive(state,c.role,c.auth.participantId,event.locationId)) ws.send(payload);
    }
  };
  const clearStroke = (ws:WebSocket,state?:State) => {
    const c=clients.get(ws);
    if(!c?.stroke) return;
    const {locationId}=c.stroke;
    c.stroke=undefined;
    relayLive(c.auth.gameId,state??store.load(c.auth.gameId),{type:"live.clear",id:c.connectionId,locationId},ws);
  };
  const publish = (gameId: string, p?: Patch) => {
    const peers=[...clients].filter(([ws,c])=>c.auth.gameId===gameId&&ws.readyState===WebSocket.OPEN);
    if(!peers.length)return;
    const state=sharedState(gameId),screens=peers.filter(([,c])=>c.role==="screen").length;
    if(p){
      for(const [ws,c] of peers)if(c.stroke&&!canEditLocation(state,c.role,c.auth.participantId,c.stroke.locationId))clearStroke(ws,state);
    }
    for (const [ws,c] of peers) {
      // Share the database read, never the private per-role projection.
      // Replace the entire filtered projection when visible objects can change.
      if (!p) {
        const participants=c.role==="screen"?[]:state.participants.filter(p=>c.role==="master"||p.role!=="screen");
        sendState(ws,JSON.stringify({ type:"presence",participants,...(c.role==="master"?{screenCount:screens,screens:screenList(gameId)}:{}) }));
      } else if (c.role === "master") {
        if (p.reset) snapshot(ws,state,screens);
        else sendState(ws,JSON.stringify({ type: "patch", patch: p }));
      } else if (!p.reset && !p.collection) {
        const patch = c.role === "screen" ? p : { revision: p.revision };
        sendState(ws,JSON.stringify({ type: "patch", patch }));
      } else {
        snapshot(ws,state,screens);
      }
    }
  };
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.post(
    "/api/games",
    wrap((req: any, res: any) => {
      const name = z.string().trim().min(1).max(80).parse(req.body.name);
      const gameId = crypto.randomUUID(),
        invite = secret(),
        screen = secret();
      const a = store.identity(gameId, "master");
      const s: State = {
        id: gameId,
        name,
        revision: 0,
        activeSceneId: null,
        sceneVersion: 0,
        locations: [],
        tokens: [],
        marks: [],
        participants: [{ id: a.participantId, name: "Мастер", role: "master" }],
        broadcast: { locationId: null, camera: { x: 0, y: 0, zoom: 1 },mode:"tokens",enabled:true },
      };
      store.db
        .prepare("INSERT INTO games VALUES(?,?,?,?)")
        .run(gameId, JSON.stringify(s), hash(invite), hash(screen));
      res.json({ auth: a, invite, screen, state: s });
    }),
  );
  app.post(
    "/api/join",
    wrap((req: any, res: any) => {
      const b = z
        .object({
          gameId: z.string().uuid(),
          key: z.string().min(20).max(100),
          role: z.enum(["player", "screen"]),
          name: z.string().trim().min(1).max(40).optional(),
        })
        .refine(b=>b.role!=="player"||!!b.name,{message:"Укажите имя игрока"})
        .parse(req.body);
      const r = store.db
        .prepare("SELECT invite,screen FROM games WHERE id=?")
        .get(b.gameId) as any;
      if (!r || r[b.role === "screen" ? "screen" : "invite"] !== hash(b.key))
        throw Error("Ссылка недействительна");
      const s = store.load(b.gameId);
      if (b.role === "player" && s.participants.length >= 100)
        throw Error("Достигнут лимит участников");
      const a = store.identity(b.gameId, b.role);
      if (b.role === "player") {
        s.participants.push({
          id: a.participantId,
          name: b.name ?? "Игрок",
          role: "player",
        });
        store.save(s);
      }
      publish(b.gameId);
      res.json({ auth: a, state: store.view(s, b.role, a.participantId) });
    }),
  );
  app.get(
    "/api/state",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      res.json(viewFor(a,role));
    }),
  );
  app.post(
    "/api/ticket",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      const ticket = secret();
      tickets.set(ticket, { auth: a, role, expires: Date.now() + 30000 });
      res.json({ ticket });
    }),
  );
  app.post(
    "/api/command",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      const result = execute(store, a, req.body);
      if (!result.duplicate) publish(a.gameId, result.patch);
      res.json(role === "master" ? result : { ...result, patch: { revision: result.patch.revision } });
    }),
  );
  app.post("/api/recovery/master/issue",wrap((req:any,res:any)=>{
    const {a}=auth(req);
    res.setHeader("Cache-Control","no-store");res.json(issueMasterRecovery(store,a));
  }));
  app.post("/api/recovery/master/redeem",wrap((req:any,res:any)=>{
    const {gameId,key}=z.object({gameId:z.string().uuid(),key:z.string().min(20).max(100)}).strict().parse(req.body);
    const a=redeemMasterRecovery(store,gameId,key);
    for(const [key,t] of tickets)if(t.auth.gameId===gameId&&t.auth.participantId===a.participantId)tickets.delete(key);
    for(const [ws,c] of clients)if(c.auth.gameId===gameId&&c.auth.participantId===a.participantId){
      clearStroke(ws);clients.delete(ws);ws.close(4003,"Access replaced");
    }
    publish(gameId);
    res.setHeader("Cache-Control","no-store");res.json({auth:a,state:viewFor(a,"master")});
  }));
  app.post("/api/recovery/issue",wrap((req:any,res:any)=>{
    const {a}=auth(req);
    const {participantId}=z.object({participantId:z.string().uuid()}).strict().parse(req.body);
    res.setHeader("Cache-Control","no-store");
    res.json(issueRecovery(store,a,participantId));
  }));
  app.post("/api/recovery/redeem",wrap((req:any,res:any)=>{
    const {gameId,key}=z.object({gameId:z.string().uuid(),key:z.string().min(20).max(100)}).strict().parse(req.body);
    const a=redeemRecovery(store,gameId,key);
    for(const [key,t] of tickets)if(t.auth.gameId===gameId&&t.auth.participantId===a.participantId)tickets.delete(key);
    for(const [ws,c] of clients)if(c.auth.gameId===gameId&&c.auth.participantId===a.participantId){
      clearStroke(ws);clients.delete(ws);ws.close(4003,"Access replaced");
    }
    publish(gameId);
    res.setHeader("Cache-Control","no-store");
    res.json({auth:a,state:store.view(store.load(gameId),"player",a.participantId)});
  }));
  // A new invitation does not replace existing identities. Ownership can be reassigned by the master.
  app.post(
    "/api/invitations",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      if (role !== "master") throw Error("Только мастер");
      const kind=z.object({kind:z.enum(["player","screen","both"]).default("both")}).parse(req.body??{}).kind;
      const keys:{invite?:string;screen?:string}={};
      store.transaction(()=>{
        if(kind!=="screen"){keys.invite=secret();store.db.prepare("UPDATE games SET invite=? WHERE id=?").run(hash(keys.invite),a.gameId);}
        if(kind!=="player"){keys.screen=secret();store.db.prepare("UPDATE games SET screen=? WHERE id=?").run(hash(keys.screen),a.gameId);}
      });
      res.setHeader("Cache-Control","no-store");res.json(keys);
    }),
  );
  app.post("/api/screens/pair",wrap((_req:any,res:any)=>{
    res.setHeader("Cache-Control","no-store");res.json(pairing.create());
  }));
  app.post("/api/screens/poll",wrap((req:any,res:any)=>{
    const {key}=z.object({key:z.string().min(20).max(100)}).strict().parse(req.body);
    res.setHeader("Cache-Control","no-store");res.json(pairing.poll(key));
  }));
  app.post("/api/screens/approve",wrap((req:any,res:any)=>{
    const {a,role}=auth(req);if(role!=="master")throw Error("Нет доступа");
    const {code}=z.object({code:z.string().regex(/^\d{6}$/)}).strict().parse(req.body);
    pairing.approve(store,a,code);
    res.setHeader("Cache-Control","no-store");res.json({ok:true});
  }));
  app.post("/api/screens/viewport",wrap((req:any,res:any)=>{
    const {a,role}=auth(req);if(role!=="screen")throw Error("Нет доступа");
    const {aspect}=z.object({aspect:z.number().finite().min(.2).max(6)}).strict().parse(req.body);
    const now=Date.now(),primary=screenViewports.get(a.gameId);
    if(primary&&primary.actor!==a.participantId&&primary.until>now)return res.json({primary:false});
    screenViewports.set(a.gameId,{actor:a.participantId,until:now+45_000});
    const s=store.load(a.gameId),b=s.broadcast;
    // Legacy games begin showing only when a real display is attached.
    const enabled=b.enabled??true;
    const mode=b.mode??(b.locationId?"master":"tokens");
    const l=s.locations.find(l=>l.id===(b.locationId??(enabled?s.activeSceneId:null)));
    // A locked frame keeps its aspect; other physical viewports contain it with padding.
    if(!b.locked&&(Math.abs((b.aspect??0)-aspect)>.005||b.enabled===undefined||b.mode===undefined)){
      const camera=l?(mode==="master"&&!b.masterView&&b.locationId?b.camera:cameraForMode(s,l,mode,aspect,b.masterView)):{x:0,y:0,zoom:1};
      s.broadcast={...b,enabled,mode,aspect,locationId:enabled&&l?l.id:null,camera};
      s.revision++;store.save(s);publish(s.id,{revision:s.revision,reset:true});
    }
    res.setHeader("Cache-Control","no-store");res.json({primary:true});
  }));
  app.post("/api/participants/revoke",wrap((req:any,res:any)=>{
    const {a,role}=auth(req);if(role!=="master")throw Error("Нет доступа");
    const {participantId,kind}=z.object({participantId:z.string().uuid(),kind:z.enum(["player","screen"])}).strict().parse(req.body);
    const s=revokeParticipant(store,a,participantId,kind);
    for(const [key,t] of tickets)if(t.auth.gameId===a.gameId&&t.auth.participantId===participantId)tickets.delete(key);
    for(const [ws,c] of clients)if(c.auth.gameId===a.gameId&&c.auth.participantId===participantId){
      clearStroke(ws,s);clients.delete(ws);ws.close(4003,"Access revoked");
    }
    if(kind==="screen"){
      pairing.revoke(a.gameId,participantId);
      if(screenViewports.get(a.gameId)?.actor===participantId)screenViewports.delete(a.gameId);
      publish(a.gameId);
    }else publish(a.gameId,{revision:s.revision,reset:true});
    res.setHeader("Cache-Control","no-store");res.json({ok:true});
  }));
  // Revocation differs from ordinary invitation rotation: invalidate every old screen session.
  app.post("/api/screens/revoke",wrap((req:any,res:any)=>{
    const {a,role}=auth(req);
    if(role!=="master")throw Error("Нет доступа");
    const screen=secret();
    store.transaction(()=>{
      store.db.prepare("UPDATE games SET screen=? WHERE id=?").run(hash(screen),a.gameId);
      store.db.prepare("DELETE FROM identities WHERE game=? AND role='screen'").run(a.gameId);
    });
    screenViewports.delete(a.gameId);pairing.revoke(a.gameId);
    for(const [key,t] of tickets)if(t.auth.gameId===a.gameId&&t.role==="screen")tickets.delete(key);
    for(const [ws,c] of clients)if(c.auth.gameId===a.gameId&&c.role==="screen"){
      clients.delete(ws);ws.close(4003,"Screen access revoked");
    }
    publish(a.gameId);
    res.setHeader("Cache-Control","no-store");res.json({screen});
  }));
  const uploadGate=new UploadGate();
  const maxGameBytes=uploadLimit(process.env.MAX_GAME_IMAGE_MB);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 40 * 1024 * 1024, files: 1,fields:5,fieldSize:2048,parts:6 },
  }).single("image");
  app.post(
    "/api/upload",
    wrap(async (req: any, res: any) => {
      const { a, role } = auth(req);
      const hasActiveToken=()=>{const s=store.load(a.gameId);return canEditLocation(s,role,a.participantId,s.activeSceneId);};
        if (req.query.replace && (role!=="master" || req.query.kind==="token")) throw Error("Нет доступа");
        if (
          role === "screen" ||
          (role !== "master" && (req.query.kind !== "token" ||
            !hasActiveToken()))
        )
          throw Error("Нет доступа");
      const release=uploadGate.acquire(a.gameId);
      let cleanup: (()=>Promise<unknown>)|undefined, committed=false;
      try{
        await new Promise<void>((resolve,reject)=>{
          const aborted=()=>reject(Error("Загрузка прервана"));
          req.once("aborted",aborted);
          upload(req,res,(error:any)=>{
            req.removeListener("aborted",aborted);
            if(error)reject(error);else resolve();
          });
        });
        if(store.authenticate(a)!==role)throw Error("Нет доступа");
      const replacement=req.query.replace?z.object({
        id:z.string().uuid(),version:z.coerce.number().int().min(1),name:z.string().trim().min(1).max(80),
        tokenSize:z.coerce.number().finite().min(4).max(1000),
      }).parse({id:req.query.replace,version:req.body.version,name:req.body.name,tokenSize:req.body.tokenSize}):null;
      if(replacement){
        const l=store.load(a.gameId).locations.find(l=>l.id===replacement.id);
        if(!l||l.version!==replacement.version)throw Error("Локация изменена. Откройте настройки снова");
      }
      if (!req.file) throw Error("Выберите изображение");
      const folder=path.join(dir,"images",a.gameId);
      const used=await folderBytes(folder);
      if(used+req.file.size>maxGameBytes)throw Error("Лимит файлов игры исчерпан");
      const name=req.query.kind==="token"?"":z.string().trim().min(1).max(80).parse(req.body.name||"Новая локация");
      const image = sharp(req.file.buffer, {
        limitInputPixels: 100_000_000,
        animated: false,
      });
      const sourceMeta = await image.metadata();
      const meta = {...sourceMeta,...sourceMeta.autoOrient};
      image.autoOrient();
      if (
        !["jpeg", "png", "webp", "avif", "heif", "tiff"].includes(
          meta.format ?? "",
        )
      )
        throw Error("Поддерживаются PNG, JPEG, WebP, AVIF, TIFF");
      if (
        !meta.width ||
        !meta.height ||
        meta.width > 32768 ||
        meta.height > 32768
      )
        throw Error(
          "Слишком большое изображение (до 32768 пикселей по стороне)",
        );
      const asset = crypto.randomUUID();
      await mkdir(folder, { recursive: true });
      const {unlink}=await import("node:fs/promises");
      cleanup=()=>Promise.allSettled([".original",".webp","-thumb.webp"].map(ext=>unlink(path.join(folder,asset+ext))));
      // Keep the original bytes for backups; serve bounded decoded previews to mobile clients.
      const { writeFile } = await import("node:fs/promises");
      await writeFile(path.join(folder, asset + ".original"), req.file.buffer);
      const previewScale = Math.min(
        1,
        8192 / meta.width,
        8192 / meta.height,
        Math.sqrt(16_000_000 / (meta.width * meta.height)),
      );
      await image
        .clone()
        .resize({
          width:
            req.query.kind === "token"
              ? 512
              : Math.max(1, Math.round(meta.width * previewScale)),
          height:
            req.query.kind === "token"
              ? 512
              : Math.max(1, Math.round(meta.height * previewScale)),
          fit: req.query.kind === "token" ? "cover" : "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 90 })
        .toFile(path.join(folder, asset + ".webp"));
      await image
        .clone()
        .resize(320, 220, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 75 })
        .toFile(path.join(folder, asset + "-thumb.webp"));
      if(await folderBytes(folder)>maxGameBytes)throw Error("Лимит файлов игры исчерпан");
      if(store.authenticate(a)!==role)throw Error("Нет доступа");
      const url = `/media/${a.gameId}/${asset}.webp`;
      if (req.query.kind === "token"){
        if(role==="player"&&!hasActiveToken())throw Error("Нет доступа");
        committed=true;return res.json({ image: url });
      }
      if(replacement){
        let result:{location:import("../shared/model.ts").Location;revision:number};
        try{
          result=store.transaction(()=>{
            const s=store.load(a.gameId);
            const old=s.locations.find(l=>l.id===replacement.id);
            if(!old||old.version!==replacement.version)throw Error("Локация изменена. Откройте настройки снова");
            const {next,sx,sy}=replaceLocationImage(s,old,{image:url,thumbnail:`/media/${a.gameId}/${asset}-thumb.webp`,width:meta.width!,height:meta.height!},replacement.name,replacement.tokenSize);
            remapLocationHistory(store,s.id,old.id,sx,sy);
            s.revision++;store.save(s);
            return {location:next,revision:s.revision};
          });
        }catch(error){throw error;}
        committed=true;
        // Unfinished strokes are expressed in the old coordinate space.
        for(const [ws,c] of clients)if(c.auth.gameId===a.gameId&&c.stroke?.locationId===replacement.id)clearStroke(ws);
        publish(a.gameId,{revision:result.revision,reset:true});
        return res.json(result.location);
      }
      const s = store.load(a.gameId);
      const l = {
        id: crypto.randomUUID(),
        name,
        image: url,
        thumbnail: `/media/${a.gameId}/${asset}-thumb.webp`,
        width: meta.width,
        height: meta.height,
        tokenSize: defaultTokenDiameter({ width: meta.width, height: meta.height }),
        published: false,
        order: Math.max(-1,...s.locations.map(l=>l.order))+1,
        version: 1,
      };
      s.locations.push(l);
      s.revision++;
      store.save(s);
      committed=true;
      publish(s.id, {
        revision: s.revision,
        collection: "locations",
        id: l.id,
        value: l,
      });
      res.json(l);
      }finally{
        try{if(!committed)await cleanup?.();}finally{release();}
      }
    }),
  );
  app.get(
    "/media/:game/:file",
    wrap(async (req: any, res: any) => {
      const { a, role } = auth(req);
      if (
        a.gameId !== req.params.game ||
        !/^[a-f0-9-]+(?:-thumb)?\.webp$/.test(req.params.file)
      )
        throw Error("Нет доступа");
      const s = store.load(a.gameId);
      const url = `/media/${a.gameId}/${req.params.file}`;
      const base = url.replace("-thumb.webp", ".webp");
      const projection=store.view(s,role,a.participantId);
      if (
        role !== "master" &&
        !projection.locations.some(l=>l.image===base||l.thumbnail===url) &&
        !projection.tokens.some(t=>t.image===base) &&
        !(role==="player"&&projection.claimableTokens?.some(t=>t.image===base))
      )
        throw Error("Изображение недоступно");
      res.setHeader("Cache-Control", "private, no-store");
      res
        .type("webp")
        .send(
          await readFile(
            path.resolve(dir, "images", a.gameId, req.params.file),
          ),
        );
    }),
  );
  app.use(
    express.static(webDir, {
      setHeaders(res, file) {
        if (file.endsWith("sw.js")) res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.join(webDir, "index.html")),
  );
  app.use((err: any, _req: any, res: any, _next: any) => {
    res.status(err?.message === "Нет доступа" ? 403 : 400).json({
      error:
        err instanceof z.ZodError
          ? "Некорректные данные"
          : err?.code === "LIMIT_FILE_SIZE"
            ? "Изображение больше 40 МБ"
            : (err.message ?? "Ошибка сервера"),
    });
  });
  server.on("upgrade", (req, socket, head) => {
    try {
      const origin=req.headers.origin;
      // Browsers must originate from this service; native/test clients without Origin still require a ticket.
      const protocol=process.env.TRUST_PROXY==="1"&&req.headers["x-forwarded-proto"]==="https"?"https":("encrypted" in req.socket&&req.socket.encrypted?"https":"http");
      if(origin&&origin!==process.env.PUBLIC_ORIGIN&&origin!==protocol+"://"+req.headers.host)throw Error("Нет доступа");
      const url = new URL(req.url ?? "", "http://localhost");
      const ticket = url.searchParams.get("ticket") ?? "";
      const t = tickets.get(ticket);
      tickets.delete(ticket);
      if (url.pathname !== "/ws" || !t || t.expires < Date.now())
        throw Error("Нет доступа");
      if(store.authenticate(t.auth)!==t.role)throw Error("Нет доступа");
      wss.handleUpgrade(req, socket, head, (ws) => {
        clients.set(ws, { ...t, alive: true, connectionId:crypto.randomUUID() });
        snapshot(ws);
        publish(t.auth.gameId);
        let count = 0;
        let start = Date.now();
        let lastStroke=0,lastPing=0;
        ws.on("pong", () => {
          const c = clients.get(ws);
          if (c) c.alive = true;
        });
        ws.on("message", (raw) => {
          if(!clients.has(ws)||ws.readyState!==WebSocket.OPEN)return;
          try {
            if (Date.now() - start > 1000) {
              count = 0;
              start = Date.now();
            }
            if (++count > 40) throw Error("Слишком много действий");
            const msg = JSON.parse(raw.toString());
            if(typeof msg?.type==="string" && msg.type.startsWith("live.")){
              const c=clients.get(ws);
              if(!c || raw.toString().length>24000) return;
              const now=Date.now();
              if(msg.type==="live.stroke" && now-lastStroke<65) return;
              if(msg.type==="live.ping" && now-lastPing<1000) return;
              try {
                const state=store.load(t.auth.gameId);
                const event=liveEvent(state,t.auth,store.authenticate(t.auth),c.connectionId,msg);
                if(event.type==="live.stroke"){
                  lastStroke=now;
                  if(c.stroke && c.stroke.locationId!==event.locationId) clearStroke(ws,state);
                  c.stroke={locationId:event.locationId,expires:now+2500};
                }else if(event.type==="live.clear"){
                  clearStroke(ws,state);
                  return;
                }else lastPing=now;
                relayLive(t.auth.gameId,state,event,ws);
              }catch{/* Ephemeral events are best effort; never acknowledge them as game commands. */}
              return;
            }
            const result = execute(store, t.auth, msg);
            if (!result.duplicate) publish(t.auth.gameId, result.patch);
            else snapshot(ws);
            sendState(ws,
              JSON.stringify({
                type: "ack",
                opId: msg.opId,
                patch: t.role === "master" ? result.patch : { revision: result.patch.revision },
              }),
            );
          } catch (e) {
            let opId;
            try {
              opId = JSON.parse(raw.toString()).opId;
            } catch {}
            sendState(ws,
              JSON.stringify({
                type: "error",
                opId,
                error:
                  e instanceof z.ZodError
                    ? "Некорректные данные"
                    : (e as Error).message,
              }),
            );
          }
        });
        ws.on("close", () => {
          clearStroke(ws);
          clients.delete(ws);
          publish(t.auth.gameId);
        });
        ws.on("error", () => ws.close());
      });
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
    }
  });
  const interval = setInterval(() => {
    for (const [ws, c] of clients) {
      if (!c.alive) {
        ws.terminate();
        continue;
      }
      c.alive = false;
      ws.ping();
    }
    store.db.prepare("DELETE FROM recovery_links WHERE expires<=?").run(Date.now());
    for (const [key, t] of tickets)
      if (t.expires < Date.now()) tickets.delete(key);
    for (const [key, l] of limits) if (l.until < Date.now()) limits.delete(key);
    for(const [key,v] of screenViewports)if(v.until<Date.now())screenViewports.delete(key);
    pairing.cleanup();
  }, 15000);
  interval.unref();
  const liveCleanup=setInterval(()=>{
    for(const [ws,c] of clients) if(c.stroke && c.stroke.expires<=Date.now()) clearStroke(ws);
  },1000);
  liveCleanup.unref();
  server.on("close", () => {
    clearInterval(liveCleanup);
    clearInterval(interval);
    wss.close();
    store.db.close();
  });
  return { app, server, store, wss };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const { server } = createApp();
  server.listen(
    Number(process.env.PORT ?? 3001),
    process.env.HOST ?? "0.0.0.0",
    () => console.log("Карта: http://localhost:" + (process.env.PORT ?? 3001)),
  );
}
