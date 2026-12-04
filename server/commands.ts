import {canClaimToken} from "../shared/tokenClaim.ts";
import { z } from "zod";
import type {
  Auth,
  State,
  Patch,
  Token,
  Mark,
  Location,
} from "../shared/model.ts";
import { Store } from "./store.ts";
import { newMarkWorldWidth } from "../shared/model.ts";
import {cameraForMode,projectorMode,projectorEnabled,playerBounds,refreshProjector,projectMasterView,DEFAULT_PROJECTOR_ASPECT} from "../shared/projectorCamera.ts";
import { recordMarks, replayMarks, lastHistoryLocation, clearLocationHistory } from "./markHistory.ts";
const id = z.string().uuid(),
  point = z.number().finite().min(-100000).max(100000),
  color = z.string().regex(/^#[0-9a-f]{6}$/i),
  name = z.string().trim().min(1).max(80);
const base = { opId: id, sceneVersion: z.number().int().min(0).optional() };
const tokenFields = {
  name,
  color,
  size: z.number().min(12).max(400),
  sizeMultiplier: z
    .union([z.literal(1), z.literal(1.5), z.literal(2)])
    .optional(),
  image: z
    .string()
    .regex(/^\/media\/[a-f0-9-]+\/[^/]+\.webp$/)
    .optional(),
};
const markFields = {
  kind: z.enum(["free", "line", "arrow", "circle", "rect", "note"]),
  points: z
    .array(point)
    .min(2)
    .max(8192)
    .refine((a) => a.length % 2 === 0),
  color,
  width: z.number().min(1).max(30),
  text: z.string().max(120).optional(),
  icon: z.string().max(8).optional(),
};
export const commandSchema = z.discriminatedUnion("type", [
  z.object({...base,type:z.literal("scene.activate"),locationId:id.nullable()}).strict(),
  z.object({
    ...base,
    type: z.literal("token.create"),
    ...tokenFields,
    owner: id.nullable().optional(),
  }),
  z.object({
    ...base,
    type: z.literal("token.update"),
    id,
    version: z.number().int(),
    ...tokenFields,
  }),
  z.object({
    ...base,
    type: z.literal("token.appearance"),
    id,
    appearanceVersion: z.number().int().min(0),
    name,
    color,
    image: tokenFields.image,
  }).strict(),
  z.object({
    ...base,
    type: z.literal("token.move"),
    id,
    version: z.number().int(),
    positionVersion: z.number().int().min(0).optional(),
    locationId: id,
    x: point,
    y: point,
  }),
  z.object({
    ...base,
    type: z.literal("token.transferGroup"),
    locationId: id,
    placements: z.array(z.object({
      id, positionVersion: z.number().int().min(0), x: point, y: point,
    }).strict()).min(1).max(100).refine(items => new Set(items.map(t => t.id)).size === items.length),
  }).strict(),
  z.object({ ...base, type: z.literal("token.claim"), id }),
  z.object({
    ...base,
    type: z.literal("token.assign"),
    id,
    owner: id.nullable(),
  }),
  z.object({
    ...base,
    type: z.literal("delete"),
    collection: z.enum(["tokens", "marks", "locations"]),
    id,
    version: z.number().int(),
  }),
  z.object({
    ...base, type:z.literal("location.reorder"),
    locations:z.array(z.object({id,version:z.number().int()}).strict()).min(1).max(1000)
      .refine(items=>new Set(items.map(l=>l.id)).size===items.length),
  }).strict(),
  z.object({
    ...base,
    type: z.literal("location.update"),
    id,
    version: z.number().int(),
    name,
    published: z.boolean(),
    tokenScale: z.number().finite().min(0.1).max(5).optional(),
    tokenSize: z.number().finite().min(4).max(1000).optional(),
    order: z.number().int().min(0).max(10000),
  }),
  z.object({
    ...base,
    type: z.literal("mark.create"),
    locationId: id,
    locationImage:z.string().optional(),
    ...markFields,
  }),
  z.object({
    ...base,
    type: z.literal("mark.update"),
    id,
    version: z.number().int(),
    ...markFields,
  }),
  z.object({
    ...base,
    type: z.literal("camera"),
    locationId: id,
    aspect: z.number().min(.2).max(6).optional(),
    camera: z.object({
      x: point,
      y: point,
      zoom: z.number().min(0.05).max(100),
    }),
  }),
  z.object({ ...base, type: z.literal("display.stop") }),
  z.object({...base,type:z.literal("display.mode"),mode:z.enum(["tokens","map","master"]),camera:z.object({x:point,y:point,zoom:z.number().min(.05).max(100)}).optional(),aspect:z.number().min(.2).max(6).optional()}).strict(),
  z.object({...base,type:z.literal("display.start")}).strict(),
  z.object({...base,type:z.literal("display.lock"),locked:z.boolean(),camera:z.object({x:point,y:point,zoom:z.number().min(.05).max(100)}).optional(),aspect:z.number().min(.2).max(6).optional()}).strict(),
  z.object({
    ...base,
    type: z.literal("display.select"),
    locationId: id,
    camera: z.object({
      x: point,
      y: point,
      zoom: z.number().min(0.05).max(100),
    }),
  }),
  z.object({ ...base, type: z.literal("mark.erase"), locationId: id,
    marks: z.array(z.object({id,version:z.number().int()}).strict()).min(1).max(100)
      .refine(items=>new Set(items.map(m=>m.id)).size===items.length),
  }).strict(),
  z.object({ ...base, type: z.literal("undo"), locationId: id.optional() }),
  z.object({ ...base, type: z.literal("redo"), locationId: id.optional() }),
]);
export function execute(
  store: Store,
  a: Auth,
  input: unknown,
): { patch: Patch; duplicate?: boolean } {
  const role = store.authenticate(a);
  if (role === "screen")
    throw Error("Общий экран доступен только для просмотра");
  const c = commandSchema.parse(input);
  if (
    (c.type === "token.create" || c.type === "token.update" || c.type === "token.appearance") &&
    c.image &&
    !c.image.startsWith(`/media/${a.gameId}/`)
  )
    throw Error("Изображение принадлежит другой игре");
  return store.transaction(() => {
    const prior = store.db
      .prepare(
        "SELECT result FROM operations WHERE game=? AND actor=? AND id=?",
      )
      .get(a.gameId, a.participantId, c.opId) as any;
    if (prior) return { patch: JSON.parse(prior.result), duplicate: true };
    const s = store.load(a.gameId);
    const previousLocation=s.locations.find(l=>l.id===s.broadcast.locationId);
    const hadPlayers=!!previousLocation&&!!playerBounds(previousLocation,s.tokens);
    if(role==="player"&&(c.sceneVersion??0)!==(s.sceneVersion??0))throw Error("Сцена изменилась. Повторите действие");
    const master = () => {
      if (role !== "master") throw Error("Только мастер");
    };
    const visible = (locationId: string) => {
      const l = s.locations.find((l) => l.id === locationId);
      if (!l || (role !== "master" && (s.activeSceneId!==locationId || !s.tokens.some(t => t.owner === a.participantId && t.purpose !== "master" && t.locationId === locationId))))
        throw Error("Локация недоступна");
      return l;
    };
    const validateMark = (l: Location, mark: {kind: Mark["kind"]; points:number[]; text?:string}) => {
      const expected = mark.kind==="note" ? 2 : mark.kind==="free" ? null : 4;
      if ((expected !== null && mark.points.length !== expected) || (mark.kind==="free" && mark.points.length<4))
        throw Error("Некорректная геометрия рисунка");
      if (mark.kind==="note" && !mark.text?.trim()) throw Error("Введите текст пометки");
      if (mark.points.some((v,i)=>v<0 || v>(i%2===0?l.width:l.height)))
        throw Error("Разместите пометку внутри карты");
    };
    const own = (t: { owner: string | null }) => {
      if (role !== "master" && t.owner !== a.participantId)
        throw Error("Это чужой объект");
    };
    const revision = (obj: { version: number }, v: number) => {
      if (obj.version !== v)
        throw Error("Объект изменён другим участником. Повторите действие");
    };
    const validateOwner = (owner: string | null, tokenId?: string) => {
      if (!owner || owner === a.participantId) return;
      if (
        !s.participants.some((p) => p.id === owner && p.role === "player")
      )
        throw Error("Участник недоступен");
    };
    let p: Patch = { revision: s.revision + 1 };
    let before: Mark | null = null;
    let undoable = false;
    const put = (collection: "tokens" | "marks" | "locations", value: any) => {
      p = { ...p, collection, id: value.id, value };
    };
    if(c.type==="scene.activate"){
      master();
      const scene=c.locationId?s.locations.find(l=>l.id===c.locationId):null;
      if(c.locationId&&!scene)throw Error("Локация недоступна");
      s.activeSceneId=c.locationId;s.sceneVersion=(s.sceneVersion??0)+1;
      if(projectorEnabled(s.broadcast)){
        const mode=projectorMode(s.broadcast);
        if(s.broadcast.locationId!==(scene?.id??null))s.broadcast={...s.broadcast,enabled:true,mode,locked:false,masterView:undefined,locationId:scene?.id??null,camera:scene?cameraForMode(s,scene,mode):{x:0,y:0,zoom:1}};
      }
      p.reset=true;
    } else if (c.type === "token.create") {
      master();
      validateOwner(c.owner ?? null);
      put("tokens", {
        id: crypto.randomUUID(),
        name: c.name,
        color: c.color,
        size: c.size,
        sizeMultiplier: c.sizeMultiplier ?? 1,
        image: c.image,
        owner: c.owner ?? null,
        purpose: c.owner === a.participantId ? "master" : "player",
        appearanceVersion: 0,
        positionVersion: 0,
        locationId: null,
        x: 0,
        y: 0,
        version: 1,
      });
    } else if (c.type === "token.transferGroup") {
      master();
      const l = visible(c.locationId);
      const placements = new Map(c.placements.map(item => [item.id, item]));
      for (const item of c.placements) {
        const t = s.tokens.find(t => t.id === item.id);
        if (!t || t.purpose !== "player") throw Error("Игровой токен недоступен");
        if ((t.positionVersion ?? 0) !== item.positionVersion)
          throw Error("Положение изменено другим участником. Выберите группу заново");
        if (item.x < 0 || item.y < 0 || item.x > l.width || item.y > l.height)
          throw Error("Выберите точки внутри карты");
      }
      s.tokens = s.tokens.map(t => {
        const item = placements.get(t.id);
        return item ? { ...t, locationId: l.id, x: item.x, y: item.y,
          positionVersion: (t.positionVersion ?? 0) + 1, version: t.version + 1 } : t;
      });
      p.reset = true;
    } else if (c.type === "token.claim") {
      const t = s.tokens.find((t) => t.id === c.id);
      if (role !== "player") throw Error("Выбор токена доступен игроку");
      if (!t || t.owner || t.purpose !== "player") throw Error("Токен уже занят или недоступен");
      if(!canClaimToken(t,s.activeSceneId))throw Error("Токен недоступен в текущей сцене");
      put("tokens", { ...t, owner: a.participantId, appearanceVersion: (t.appearanceVersion ?? 0) + 1, positionVersion: (t.positionVersion ?? 0) + 1, version: t.version + 1 });
    } else if (c.type === "token.assign") {
      master();
      const t = s.tokens.find((t) => t.id === c.id);
      if (!t) throw Error("Токен не найден");
      validateOwner(c.owner, t.id);
      put("tokens", { ...t, owner: c.owner, purpose: c.owner === a.participantId ? "master" : "player", appearanceVersion: (t.appearanceVersion ?? 0) + 1, positionVersion: (t.positionVersion ?? 0) + 1, version: t.version + 1 });
    } else if (c.type === "token.appearance") {
      const t = s.tokens.find((t) => t.id === c.id);
      if (!t) throw Error("Токен не найден");
      own(t);
      if(role==="player")visible(t.locationId??"");
      if ((t.appearanceVersion ?? 0) !== c.appearanceVersion)
        throw Error("Оформление изменено другим участником. Откройте редактор снова");
      put("tokens", { ...t, name: c.name, color: c.color, image: c.image,
        appearanceVersion: (t.appearanceVersion ?? 0) + 1, version: t.version + 1 });
    } else if (c.type === "token.move" || c.type === "token.update") {
      const t = s.tokens.find((t) => t.id === c.id);
      if (!t) throw Error("Токен не найден");
      own(t);
      if (c.type === "token.move") {
        if (c.positionVersion === undefined) revision(t, c.version);
        else if ((t.positionVersion ?? 0) !== c.positionVersion)
          throw Error("Положение изменено другим участником. Повторите действие");
        if (role !== "master" && t.locationId !== c.locationId)
          throw Error("Локация недоступна: переносит только мастер");
        const l = visible(c.locationId);
        if (c.x < 0 || c.y < 0 || c.x > l.width || c.y > l.height)
          throw Error("Выберите точку внутри карты");
        put("tokens", {
          ...t,
          locationId: c.locationId,
          x: c.x,
          y: c.y,
          positionVersion: (t.positionVersion ?? 0) + 1,
          version: t.version + 1,
        });
      } else {
        master();
        revision(t, c.version);
        put("tokens", {
          ...t,
          name: c.name,
          color: c.color,
          size: c.size,
          sizeMultiplier: c.sizeMultiplier ?? t.sizeMultiplier ?? 1,
          image: c.image,
          appearanceVersion: (t.appearanceVersion ?? 0) + 1,
          version: t.version + 1,
        });
      }
    } else if (c.type === "location.reorder") {
      master();
      if(c.locations.length!==s.locations.length)throw Error("Список локаций изменился. Повторите действие");
      const byId=new Map(s.locations.map(l=>[l.id,l]));
      const ordered=c.locations.map((item,order)=>{
        const l=byId.get(item.id);
        if(!l)throw Error("Список локаций изменился. Повторите действие");
        revision(l,item.version);
        return l.order===order?l:{...l,order,version:l.version+1};
      });
      s.locations=ordered;
      p.reset=true;
    } else if (c.type === "location.update") {
      master();
      const l = visible(c.id);
      revision(l, c.version);
      put("locations", {
        ...l,
        name: c.name,
        published: c.published,
        tokenScale: c.tokenScale ?? l.tokenScale ?? 1,
        tokenSize: c.tokenSize ?? l.tokenSize,
        order: c.order,
        version: l.version + 1,
      });
      p.reset = l.published !== c.published;
    } else if (c.type === "mark.create") {
      const l = visible(c.locationId);
      if(c.locationImage!==undefined&&c.locationImage!==l.image)throw Error("Изображение локации изменилось. Повторите действие");
      validateMark(l,c);
      put("marks", {
        id: crypto.randomUUID(),
        locationId: c.locationId,
        owner: a.participantId,
        kind: c.kind,
        points: c.points,
        color: c.color,
        width: c.width,
        worldWidth: c.kind === "note" ? undefined : newMarkWorldWidth(l,c.width),
        text: c.text,
        icon: c.icon,
        version: 1,
      });
      undoable = true;
    } else if (c.type === "mark.update") {
      const m = s.marks.find((m) => m.id === c.id);
      if (!m) throw Error("Пометка не найдена");
      const l = visible(m.locationId);
      own(m);
      revision(m, c.version);
      validateMark(l,c);
      before = m;
      put("marks", {
        ...m,
        kind: c.kind,
        points: c.points,
        color: c.color,
        width: c.width,
        worldWidth: c.kind === "note" ? undefined :
          m.worldWidth === undefined ? undefined : m.worldWidth * c.width / m.width,
        text: c.text,
        icon: c.icon,
        version: m.version + 1,
      });
      undoable = true;
    } else if (c.type === "mark.erase") {
      visible(c.locationId);
      const selected = c.marks.map(item => {
        const mark = s.marks.find(m => m.id === item.id && m.locationId === c.locationId);
        if (!mark) throw Error("Пометка не найдена");
        own(mark);
        revision(mark,item.version);
        return mark;
      });
      recordMarks(store,s.id,a.participantId,c.locationId,selected.map(before=>({before,after:null})));
      const ids = new Set(selected.map(m=>m.id));
      s.marks = s.marks.filter(m=>!ids.has(m.id));
      p.reset = true;
    } else if (c.type === "delete") {
      const obj = (s[c.collection] as any[]).find((x) => x.id === c.id);
      if (!obj) throw Error("Объект не найден");
      revision(obj, c.version);
      if (c.collection === "marks") {
        visible(obj.locationId);
        own(obj);
        before = obj;
        undoable = true;
      } else master();
      p = {
        ...p,
        collection: c.collection,
        id: c.id,
        deleted: true,
        reset: c.collection === "locations",
      };
      if (c.collection === "locations") {
        if (s.tokens.some(t => t.locationId === c.id))
          throw Error("Сначала перенесите токены из локации");
        if (s.broadcast.locationId === c.id)
          throw Error("Сначала остановите показ локации");
        if(s.activeSceneId===c.id)throw Error("Сначала закройте активную сцену");
        s.marks = s.marks.filter((m) => m.locationId !== c.id);
        clearLocationHistory(store,s.id,c.id);
      }
    } else if (c.type === "camera") {
      master();
      visible(c.locationId);
      if (s.broadcast.locationId === c.locationId && !s.broadcast.locked && projectorMode(s.broadcast)==="master"){
        const l=visible(c.locationId);
        p.broadcast={...s.broadcast,masterView:c.aspect?{camera:c.camera,aspect:c.aspect}:undefined,camera:c.aspect?projectMasterView(l,c.camera,c.aspect,s.broadcast.aspect??DEFAULT_PROJECTOR_ASPECT):c.camera};
      }
    } else if (c.type === "display.select") {
      master();
      visible(c.locationId);
      p.broadcast = { ...s.broadcast,locationId: c.locationId, camera: c.camera,mode:"master",enabled:true,locked:false,masterView:undefined };
      if(s.activeSceneId!==c.locationId){s.activeSceneId=c.locationId;s.sceneVersion=(s.sceneVersion??0)+1;}
      p.reset = true;
    } else if(c.type==="display.mode"||c.type==="display.start"){
      master();
      const l=s.locations.find(l=>l.id===s.activeSceneId);
      const mode=c.type==="display.mode"?c.mode:projectorMode(s.broadcast);
      const enabled=c.type==="display.start"?true:projectorEnabled(s.broadcast);
      const masterView=c.type==="display.mode"&&c.camera&&c.aspect?{camera:c.camera,aspect:c.aspect}:undefined;
      if(c.type==="display.mode"&&s.broadcast.locked){
        // Mode selection configures what will happen on unlock; it cannot change a frozen frame.
        p.broadcast={...s.broadcast,mode,masterView};
      }else{
        p.broadcast={...s.broadcast,mode,enabled,locked:false,masterView,locationId:enabled&&l?l.id:null,camera:l?cameraForMode(s,l,mode,s.broadcast.aspect,masterView):{x:0,y:0,zoom:1}};
        p.reset=true;
      }
    } else if(c.type==="display.lock"){
      master();
      const b=s.broadcast,l=s.locations.find(l=>l.id===b.locationId);
      if(!l||!projectorEnabled(b))throw Error("Сначала откройте сцену на проекторе");
      if(c.locked){p.broadcast={...b,locked:true,aspect:b.aspect??DEFAULT_PROJECTOR_ASPECT};}
      else if(b.locked){
        const mode=projectorMode(b);
        const masterView=mode==="master"&&c.camera&&c.aspect?{camera:c.camera,aspect:c.aspect}:b.masterView;
        p.broadcast={...b,locked:false,masterView,camera:mode==="master"&&!masterView?b.camera:cameraForMode(s,l,mode,b.aspect,masterView)};
      }
    } else if (c.type === "display.stop") {
      master();
      p.broadcast = { ...s.broadcast, locationId: null,enabled:false,locked:false,masterView:undefined };
      p.reset = true;
    } else if (c.type === "undo" || c.type === "redo") {
      const locationId = c.locationId ?? (role === "player"
        ? s.activeSceneId
        : lastHistoryLocation(store,s.id,a.participantId,c.type));
      if (!locationId) throw Error("Нет действия для отмены или повтора");
      visible(locationId);
      replayMarks(store,s,a.participantId,locationId,c.type);
      p.reset = true;
    }
    if (undoable) {
      const after = p.deleted ? null : p.value as Mark;
      recordMarks(store,s.id,a.participantId,(after ?? before)!.locationId,[{before,after}]);
      p.reset = true;
    }
    if (p.collection) {
      const arr = s[p.collection] as any[];
      const i = arr.findIndex((x) => x.id === p.id);
      if (p.deleted) {
        if (i >= 0) arr.splice(i, 1);
      } else if (i >= 0) arr[i] = p.value;
      else arr.push(p.value);
    }
    if (p.broadcast) s.broadcast = p.broadcast;
    if(c.type.startsWith("token.")||c.type==="delete"||c.type==="location.update"){
      const next=refreshProjector(s,hadPlayers);if(next){s.broadcast=next;p.broadcast=next;}
      else if(c.type==="location.update"&&!s.broadcast.locked&&s.broadcast.mode==="map"&&s.broadcast.locationId===c.id){
        const l=s.locations.find(l=>l.id===c.id);if(l){s.broadcast={...s.broadcast,camera:cameraForMode(s,l,"map")};p.broadcast=s.broadcast;}
      }
    }
    s.revision = p.revision;
    store.save(s);
    store.db
      .prepare("INSERT INTO operations VALUES(?,?,?,?,?)")
      .run(s.id, a.participantId, c.opId, JSON.stringify(p), Date.now());
    return { patch: p };
  });
}
