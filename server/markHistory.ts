import type { Mark, State } from "../shared/model.ts";
import type { Store } from "./store.ts";
import { remapMark } from "./locationGeometry.ts";

type Head = { stamp: string; version: number };
type Frame = { stamp: string; mark: Mark | null };
type Change = { id: string; before: Frame; after: Frame };
type Entry = Change[];
type History = { undo: Entry[]; redo: Entry[] };
const LIMIT = 50;

function head(store: Store, game: string, id: string, mark?: Mark): Head {
  const row = store.db.prepare("SELECT stamp,version FROM mark_heads WHERE game=? AND id=?").get(game,id) as Head | undefined;
  return row ?? { stamp: mark ? "legacy:" + id + ":" + mark.version : "absent:" + id, version: mark?.version ?? 0 };
}
function setHead(store: Store, game: string, location: string, id: string, stamp: string, version: number) {
  store.db.prepare("INSERT OR REPLACE INTO mark_heads(game,location,id,stamp,version) VALUES(?,?,?,?,?)").run(game,location,id,stamp,version);
}
function load(store: Store, game: string, actor: string, location: string): History {
  const row = store.db.prepare("SELECT history FROM mark_history WHERE game=? AND actor=? AND location=?").get(game,actor,location) as {history:string} | undefined;
  return row ? JSON.parse(row.history) : {undo:[],redo:[]};
}
function save(store: Store, game: string, actor: string, location: string, h: History) {
  store.db.prepare("INSERT OR REPLACE INTO mark_history(game,actor,location,history,updated) VALUES(?,?,?,?,?)").run(game,actor,location,JSON.stringify(h),Date.now());
}
export function recordMarks(store: Store, game: string, actor: string, location: string, changes: {before: Mark | null; after: Mark | null}[]) {
  const entry: Entry = changes.map(({before,after}) => {
    const id = (after ?? before)!.id;
    const prev = head(store,game,id,before ?? undefined);
    const stamp = crypto.randomUUID();
    setHead(store,game,location,id,stamp,Math.max(prev.version+1,after?.version ?? 0));
    return {id,before:{stamp:prev.stamp,mark:before},after:{stamp,mark:after}};
  });
  const h = load(store,game,actor,location);
  h.undo.push(entry);
  h.undo = h.undo.slice(-LIMIT);
  h.redo = [];
  save(store,game,actor,location,h);
}
export function lastHistoryLocation(store: Store, game: string, actor: string, direction: "undo"|"redo") {
  const rows = store.db.prepare("SELECT location,history FROM mark_history WHERE game=? AND actor=? ORDER BY updated DESC,rowid DESC").all(game,actor) as {location:string;history:string}[];
  return rows.find(r => (JSON.parse(r.history) as History)[direction].length)?.location;
}
export function historySummary(store: Store, game: string, actor: string, locations: string[]) {
  return Object.fromEntries(locations.map(location => {
    const h = load(store,game,actor,location);
    return [location,{undo:h.undo.length>0,redo:h.redo.length>0}];
  }));
}
export function replayMarks(store: Store, s: State, actor: string, location: string, direction: "undo"|"redo") {
  const h = load(store,s.id,actor,location);
  const entry = h[direction].at(-1);
  if (!entry) throw Error(direction==="undo" ? "Нет действия для отмены" : "Нет действия для повтора");
  const source = direction==="undo" ? "after" : "before";
  const target = direction==="undo" ? "before" : "after";
  // A logical stamp can be restored by undo/redo, while public object versions only increase.
  // This allows consecutive edits of the same mark to be undone without accepting stale writes.
  for (const change of entry) {
    const current = s.marks.find(m=>m.id===change.id);
    const expected = change[source];
    if (head(store,s.id,change.id,current).stamp !== expected.stamp ||
        Boolean(current) !== Boolean(expected.mark) ||
        (current && current.locationId !== location))
      throw Error("Объект уже изменён. Отмена или повтор недоступны");
  }
  for (const change of entry) {
    const current = s.marks.find(m=>m.id===change.id);
    const previous = head(store,s.id,change.id,current);
    const frame = change[target];
    const version = previous.version+1;
    const index = s.marks.findIndex(m=>m.id===change.id);
    if (frame.mark) {
      const restored = {...frame.mark,version};
      if(index<0) s.marks.push(restored); else s.marks[index]=restored;
    } else if(index>=0) s.marks.splice(index,1);
    setHead(store,s.id,location,change.id,frame.stamp,version);
  }
  h[direction].pop();
  h[direction==="undo"?"redo":"undo"].push(entry);
  save(store,s.id,actor,location,h);
}
export function clearLocationHistory(store: Store, game: string, location: string) {
  store.db.prepare("DELETE FROM mark_history WHERE game=? AND location=?").run(game,location);
  store.db.prepare("DELETE FROM mark_heads WHERE game=? AND location=?").run(game,location);
}

/** Preserve logical history while transforming every stored geometry and invalidating stale public versions. */
export function remapLocationHistory(store:Store,game:string,location:string,sx:number,sy:number){
 const rows=store.db.prepare("SELECT actor,history FROM mark_history WHERE game=? AND location=?").all(game,location) as {actor:string;history:string}[];
 for(const row of rows){
  const h=JSON.parse(row.history) as History;
  for(const entry of [...h.undo,...h.redo])for(const change of entry)for(const frame of [change.before,change.after]){
   if(frame.mark)frame.mark=remapMark(frame.mark,sx,sy);
  }
  store.db.prepare("UPDATE mark_history SET history=? WHERE game=? AND actor=? AND location=?").run(JSON.stringify(h),game,row.actor,location);
 }
 store.db.prepare("UPDATE mark_heads SET version=version+1 WHERE game=? AND location=?").run(game,location);
}
