import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import type { State, Auth, Role, Patch } from "../shared/model.ts";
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
  }
  load(id: string): State {
    const row = this.db
      .prepare("SELECT state FROM games WHERE id=?")
      .get(id) as any;
    if (!row) throw Error("Игра не найдена");
    return JSON.parse(row.state);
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
  view(s: State, role: Role): State {
    if (role === "master") return s;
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
    const ids = new Set(
      s.locations.filter((x) => x.published).map((x) => x.id),
    );
    return {
      ...s,
      locations: s.locations.filter((x) => ids.has(x.id)),
      tokens: s.tokens.map((t) =>
        t.locationId && !ids.has(t.locationId)
          ? { ...t, locationId: null, x: 0, y: 0 }
          : t,
      ),
      marks: s.marks.filter((m) => ids.has(m.locationId)),
      broadcast:
        s.broadcast.locationId && !ids.has(s.broadcast.locationId)
          ? { ...s.broadcast, locationId: null }
          : s.broadcast,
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
