import {maySelfClaim} from "../shared/permissions.ts";
import {claimOptions} from "../shared/tokenClaim.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import type { State, Auth, Role, Patch } from "../shared/model.ts";
import { historySummary } from "./markHistory.ts";
export const secret = () => randomBytes(32).toString("base64url");
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export class Store {
  db: DatabaseSync;
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(`${dir}/games.sqlite`);
    this.db.exec(
      `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY,state TEXT NOT NULL,invite TEXT NOT NULL,screen TEXT NOT NULL); CREATE TABLE IF NOT EXISTS identities(game TEXT,id TEXT,hash TEXT NOT NULL,role TEXT NOT NULL,PRIMARY KEY(game,id)); CREATE TABLE IF NOT EXISTS operations(game TEXT,actor TEXT,id TEXT,result TEXT,created INTEGER,PRIMARY KEY(game,actor,id)); CREATE TABLE IF NOT EXISTS undo(game TEXT,actor TEXT,entry TEXT,PRIMARY KEY(game,actor));`,
    );
    this.db.exec("CREATE TABLE IF NOT EXISTS master_recovery(game TEXT PRIMARY KEY, actor TEXT NOT NULL, hash TEXT NOT NULL);");
    this.db.exec("CREATE TABLE IF NOT EXISTS recovery_links(game TEXT NOT NULL,actor TEXT NOT NULL,hash TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(game,actor)); CREATE INDEX IF NOT EXISTS recovery_links_hash ON recovery_links(game,hash);");
    this.db.exec("CREATE TABLE IF NOT EXISTS mark_history(game TEXT, actor TEXT, location TEXT, history TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(game,actor,location)); CREATE TABLE IF NOT EXISTS mark_heads(game TEXT, location TEXT, id TEXT, stamp TEXT NOT NULL, version INTEGER NOT NULL, PRIMARY KEY(game,id));");
  }
  load(id: string): State {
    const row = this.db
      .prepare("SELECT state FROM games WHERE id=?")
      .get(id) as any;
    if (!row) throw Error("Игра не найдена");
    const state = JSON.parse(row.state) as State;
    if(state.activeSceneId===undefined){
      state.activeSceneId=state.broadcast.locationId;
      state.sceneVersion=0;
    }
    // Compatibility for saved campaigns created before explicit token purpose.
    for (const token of state.tokens) {
      if (token.purpose) continue;
      const owner = token.owner ? this.db.prepare("SELECT role FROM identities WHERE game=? AND id=?").get(id, token.owner) as { role: Role } | undefined : undefined;
      token.purpose = owner?.role === "master" ? "master" : "player";
    }
    return state;
  }
  save(s: State) {
    this.db
      .prepare("UPDATE games SET state=? WHERE id=?")
      .run(JSON.stringify(s), s.id);
  }
  authenticate(a: Auth) {
    if (
      !a ||
      typeof a.gameId !== "string" ||
      typeof a.participantId !== "string" ||
      typeof a.secret !== "string"
    )
      throw Error("Нет доступа");
    const r = this.db
      .prepare("SELECT * FROM identities WHERE game=? AND id=?")
      .get(a.gameId, a.participantId) as any;
    if (
      !r ||
      !timingSafeEqual(Buffer.from(r.hash), Buffer.from(hash(a.secret)))
    )
      throw Error("Нет доступа");
    return r.role as Role;
  }
  identity(gameId: string, role: Role): Auth {
    const a = {
      gameId,
      participantId: crypto.randomUUID(),
      secret: secret(),
      role,
    };
    this.db
      .prepare("INSERT INTO identities VALUES(?,?,?,?)")
      .run(gameId, a.participantId, hash(a.secret), role);
    return a;
  }
  view(s: State, role: Role, participantId?: string): State {
    if (role === "master") return { ...s, history: participantId ? historySummary(this,s.id,participantId,s.locations.map(l=>l.id)) : {} };
    if (role === "screen")
      return {
        ...s,
        locations: s.locations.filter((l) => l.id === s.broadcast.locationId),
        tokens: s.tokens.filter(
          (t) =>
            t.locationId !== null && t.locationId === s.broadcast.locationId,
        ),
        marks: s.marks.filter((m) => m.locationId === s.broadcast.locationId),
        participants: [],
      };
    const locationId = s.activeSceneId ?? null;
    return {
      ...s,
      locations: locationId ? s.locations.filter(l => l.id === locationId) : [],
      tokens: [
        ...(locationId ? s.tokens.filter(t=>t.locationId===locationId) : []),
        ...s.tokens.filter(t=>t.owner===participantId&&(!locationId||t.locationId!==locationId)).map(t=>({...t,sceneStatus:t.locationId?"other-scene" as const:"unplaced" as const,locationId:null,x:0,y:0})),
      ],
      claimableTokens: participantId&&maySelfClaim(s,participantId)?claimOptions(s):[],
      marks: locationId ? s.marks.filter(m => m.locationId === locationId) : [],
      participants: s.participants.filter(p => p.role !== "screen"),
      history: participantId && locationId ? historySummary(this,s.id,participantId,[locationId]) : {},
      broadcast: { locationId: null, camera: { x: 0, y: 0, zoom: 1 } },
    };
  }
  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
}
