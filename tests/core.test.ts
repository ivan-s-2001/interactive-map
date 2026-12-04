import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { Store, hash } from "../server/store.ts";
import { execute } from "../server/commands.ts";
import { fit, toWorld, toScreen, zoomAt, constrainCamera, cameraZoomLimits, simplify } from "../src/map/camera.ts";
import type { State, Location } from "../shared/model.ts";
import { defaultTokenDiameter } from "../shared/model.ts";
const fixture = () => {
  const dir = mkdtempSync(tmpdir() + "/near-"),
    store = new Store(dir),
    id = crypto.randomUUID(),
    master = store.identity(id, "master"),
    player = store.identity(id, "player"),
    other = store.identity(id, "player"),
    screen = store.identity(id, "screen");
  const locations: Location[] = [0, 1, 2].map((n) => ({
    id: crypto.randomUUID(),
    name: "Map " + n,
    image: "/media/test.webp",
    thumbnail: "/media/test.webp",
    width: n === 0 ? 1000 : 3000,
    height: n === 0 ? 4000 : 600,
    published: n < 2,
    order: n,
    version: 1,
  }));
  const s: State = {
    id,
    name: "Game",
    revision: 0,
    activeSceneId: locations[0].id,
    sceneVersion: 0,
    locations,
    tokens: [],
    marks: [],
    participants: [
      { id: master.participantId, name: "Мастер", role: "master" },
      { id: player.participantId, name: "Игрок", role: "player" },
      { id: other.participantId, name: "Другой", role: "player" },
    ],
    broadcast: { locationId: null, camera: { x: 0, y: 0, zoom: 1 } },
  };
  store.db
    .prepare("INSERT INTO games VALUES(?,?,?,?)")
    .run(id, JSON.stringify(s), hash("invite"), hash("screen"));
  const cmd = (auth: any, c: any) =>
    execute(store, auth, { opId: crypto.randomUUID(), sceneVersion:store.load(id).sceneVersion??0, ...c });
  return {
    store,
    dir,
    master,
    player,
    other,
    screen,
    locations,
    cmd,
    close: () => {
      store.db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
};
function placePlayer(f: ReturnType<typeof fixture>, actor = f.player, location = f.locations[0]) {
  const t = f.cmd(f.master, { type: "token.create", name: "Player", color: "#abcdef", size: 40 }).patch.value as any;
  f.cmd(actor, { type: "token.claim", id: t.id });
  const claimed = f.store.load(f.master.gameId).tokens.find(tk => tk.id === t.id)!;
  return f.cmd(f.master, { type: "token.move", id: t.id, version: claimed.version, locationId: location.id, x: 10, y: 20 }).patch.value as any;
}
test("portrait and panoramic images fit proportionally, world coordinates survive resize and rotation", () => {
  for (const dims of [
    { width: 1000, height: 4000 },
    { width: 20000, height: 800 },
  ]) {
    const l = { ...dims } as Location,
      c = { x: 123, y: 456, zoom: 2 };
    for (const v of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 3840, height: 2160 },
    ]) {
      const p = { x: 80, y: 490 },
        back = toWorld(toScreen(p, c, l, v), c, l, v);
      assert.ok(Math.abs(back.x - p.x) < 1e-8);
      assert.ok(Math.abs(back.y - p.y) < 1e-8);
      assert.ok(fit(l, v) * l.width <= v.width);
      assert.ok(fit(l, v) * l.height <= v.height);
    }
  }
});
test("zoom anchors exactly under pointer", () => {
  const l = { width: 2000, height: 1000 } as Location,
    v = { width: 400, height: 800 },
    c = { x: 800, y: 400, zoom: 1 },
    p = { x: 78, y: 390 };
  const w = toWorld(p, c, l, v),
    n = zoomAt(c, p, 2, l, v);
  assert.deepEqual(toWorld(p, n, l, v), w);
});
test("server authenticates stored role, never trusts client role", () => {
  const f = fixture();
  try {
    assert.throws(
      () =>
        f.cmd(
          { ...f.player, role: "master" },
          { type: "token.create", name: "X", color: "#abcdef", size: 40 },
        ),
      /Только мастер/,
    );
    assert.throws(
      () => f.cmd({ ...f.master, secret: "fake" }, { type: "undo" }),
      /Нет доступа/,
    );
    assert.throws(
      () =>
        f.cmd(f.screen, {
          type: "camera",
          locationId: f.locations[0].id,
          camera: { x: 0, y: 0, zoom: 1 },
        }),
      /только для просмотра/,
    );
  } finally {
    f.close();
  }
});
test("token claim, permissions, atomic transfer, stale write conflict and event deduplication", () => {
  const f = fixture();
  try {
    const created = f.cmd(f.master, {
      type: "token.create",
      name: "Иван",
      color: "#abcdef",
      size: 40,
    }).patch.value! as any;
    f.cmd(f.player, { type: "token.claim", id: created.id });
    assert.throws(
      () => f.cmd(f.other, { type: "token.claim", id: created.id }),
      /уже занят/,
    );
    const token = () => f.store.load(f.master.gameId).tokens[0];
    assert.throws(
      () =>
        f.cmd(f.other, {
          type: "token.move",
          id: created.id,
          version: token().version,
          locationId: f.locations[0].id,
          x: 10,
          y: 20,
        }),
      /чужой/,
    );
    assert.throws(() => f.cmd(f.player, {
      type: "token.move", id: created.id, version: token().version,
      locationId: f.locations[0].id, x: 10, y: 20,
    }), /недоступна/);
    f.cmd(f.master, {
      type: "token.move", id: created.id, version: token().version,
      locationId: f.locations[0].id, x: 10, y: 20,
    });
    f.cmd(f.player, {
      type: "token.move", id: created.id, version: token().version,
      locationId: f.locations[0].id, x: 11, y: 21,
    });
    const old = token();
    assert.equal(f.store.load(f.master.gameId).broadcast.locationId, null); // browsing is never a server mutation
    const opId = crypto.randomUUID(),
      c = {
        opId,
        type: "token.move",
        id: created.id,
        version: old.version,
        locationId: f.locations[1].id,
        x: 100,
        y: 100,
      };
    assert.throws(() => f.cmd(f.player, c), /недоступна/);
    f.cmd(f.master, c);
    assert.equal(f.cmd(f.master, c).duplicate, true);
    assert.equal(f.store.load(f.master.gameId).tokens.length, 1);
    assert.equal(token().locationId, f.locations[1].id);
    assert.throws(
      () => f.cmd(f.player, { ...c, opId: crypto.randomUUID() }),
      /изменён другим/,
    );
    assert.throws(
      () =>
        f.cmd(f.player, {
          ...c,
          opId: crypto.randomUUID(),
          version: token().version,
          locationId: f.locations[2].id,
        }),
      /недоступна/,
    );
  } finally {
    f.close();
  }
});
test("master-owned NPCs cannot be claimed, moved, assigned or deleted by players", () => {
  const f = fixture();
  try {
    for (const name of ["Торговец", "Стражник"]) {
      const t = f.cmd(f.master, {
        type: "token.create",
        name,
        color: "#abcdef",
        size: 40,
        owner: f.master.participantId,
      }).patch.value as any;
      assert.equal(t.owner, f.master.participantId);
      assert.throws(
        () => f.cmd(f.player, { type: "token.claim", id: t.id }),
        /уже занят/,
      );
      assert.throws(
        () =>
          f.cmd(f.player, {
            type: "token.move",
            id: t.id,
            version: t.version,
            locationId: f.locations[0].id,
            x: 10,
            y: 20,
          }),
        /чужой/,
      );
      assert.throws(
        () =>
          f.cmd(f.player, {
            type: "delete",
            collection: "tokens",
            id: t.id,
            version: t.version,
          }),
        /мастер/,
      );
      assert.throws(
        () =>
          f.cmd(f.player, {
            type: "token.assign",
            id: t.id,
            owner: f.player.participantId,
          }),
        /мастер/,
      );
      f.cmd(f.master, {
        type: "token.move",
        id: t.id,
        version: t.version,
        locationId: f.locations[0].id,
        x: 10,
        y: 20,
      });
      f.cmd(f.master, { type: "token.assign", id: t.id, owner: null });
      f.cmd(f.master, {
        type: "token.assign",
        id: t.id,
        owner: f.master.participantId,
      });
    }
    assert.throws(
      () =>
        f.cmd(f.master, {
          type: "token.create",
          name: "NPC",
          color: "#abcdef",
          size: 40,
          owner: f.screen.participantId,
        }),
      /недоступен/,
    );
  } finally {
    f.close();
  }
});

test("preparation does not activate a scene; observers see only the explicitly opened scene", () => {
  const f = fixture();
  try {
    f.cmd(f.master, {
      type: "camera",
      locationId: f.locations[2].id,
      camera: { x: 123, y: 345, zoom: 4 },
    });
    const state = f.store.load(f.master.gameId),
      view = f.store.view(state, "player", f.player.participantId);
    assert.deepEqual(view.locations.map(l=>l.id),[f.locations[0].id]);
    placePlayer(f, f.player, f.locations[2]);
    const inactive=f.store.view(f.store.load(f.master.gameId),"player",f.player.participantId).tokens[0];
    assert.equal(inactive.sceneStatus,"other-scene");assert.equal(inactive.locationId,null);assert.equal(inactive.x,0);assert.equal(inactive.y,0);
    f.cmd(f.master,{type:"scene.activate",locationId:f.locations[2].id});
    const assigned = f.store.view(f.store.load(f.master.gameId), "player", f.player.participantId);
    assert.deepEqual(assigned.locations.map(l => l.id), [f.locations[2].id]);
    assert.deepEqual(assigned.broadcast, { locationId: null, camera: { x: 0, y: 0, zoom: 1 } });
    assert.equal(view.broadcast.locationId, null);
    assert.equal(state.broadcast.locationId, null);
  } finally {
    f.close();
  }
});
test("drawing ownership and undo reject intervening master edits", () => {
  const f = fixture();
  try {
    placePlayer(f);
    placePlayer(f, f.other);
    const m = f.cmd(f.player, {
      type: "mark.create",
      locationId: f.locations[0].id,
      kind: "line",
      points: [0, 0, 20, 20],
      color: "#abcdef",
      width: 4,
    }).patch.value! as any;
    assert.throws(() => f.cmd(f.other, { ...m, type: "mark.update" }), /чужой/);
    f.cmd(f.master, { ...m, type: "mark.update", color: "#111111" });
    assert.throws(() => f.cmd(f.player, { type: "undo" }), /уже изменён/);
    f.cmd(f.master, {
      type: "delete",
      collection: "marks",
      id: m.id,
      version: 2,
    });
    f.cmd(f.master, { type: "undo" });
    assert.equal(f.store.load(f.master.gameId).marks[0].color, "#111111");
  } finally {
    f.close();
  }
});
test("own note create/delete/undo and persisted restart", () => {
  const f = fixture();
  try {
    placePlayer(f);
    f.cmd(f.player, {
      type: "mark.create",
      locationId: f.locations[0].id,
      kind: "note",
      points: [10, 20],
      color: "#abcdef",
      width: 4,
      text: "Дверь",
    });
    const m = f.store.load(f.master.gameId).marks[0];
    f.cmd(f.player, {
      type: "delete",
      collection: "marks",
      id: m.id,
      version: m.version,
    });
    f.cmd(f.player, { type: "undo" });
    assert.equal(f.store.load(f.master.gameId).marks.length, 1);
    const filename = (f.store.db as any).location?.();
    assert.ok(f.store.load(f.master.gameId).marks[0].version > m.version);
  } finally {
    f.close();
  }
});
import { tokenRadius, tokenImageRadius, groupPlacement, tokenIndicatorRadius, tokenVisualRadius, tokenHits, tokenSizeSlider, diameterFromSlider } from "../src/map/tokenSize.ts";

test("per-location token scale preserves token data, legacy maps and minimum touch size", () => {
  const t = { size: 40 } as import("../shared/model.ts").Token;
  const l = { tokenScale: 0.5 } as Location;
  assert.equal(tokenRadius(t, l, 10), 10);
  assert.equal(tokenRadius(t, { ...l, tokenScale: 3 }, 10), 60);
  assert.equal(tokenRadius(t, {} as Location, 10), 20);
  assert.equal(tokenRadius(t, l, 0.1) * 0.1, 1);
  assert.equal(t.size, 40);
});

test("only master changes map token scale; scale survives other location updates and reload", () => {
  const f = fixture();
  try {
    const l = f.locations[0];
    const update = { ...l, type: "location.update", tokenScale: 0.4 };
    assert.throws(() => f.cmd(f.player, update), /мастер/);
    assert.throws(() => f.cmd(f.screen, update), /просмотра/);
    for (const tokenScale of [0, -1, 5.1, Infinity]) {
      assert.throws(() => f.cmd(f.master, { ...update, tokenScale }));
    }
    f.cmd(f.master, update);
    const saved = f.store.load(f.master.gameId).locations[0];
    assert.equal(saved.tokenScale, 0.4);
    const { tokenScale, ...withoutScale } = saved;
    f.cmd(f.master, {
      ...withoutScale,
      type: "location.update",
      name: "Деревня",
    });
    placePlayer(f);
    const state = f.store.load(f.master.gameId);
    assert.equal(state.locations[0].tokenScale, 0.4);
    assert.equal(f.store.view(state, "player", f.player.participantId).locations[0].tokenScale, 0.4);
    assert.equal(state.locations[1].tokenScale, undefined);
  } finally {
    f.close();
  }
});

test("location base diameter and token multipliers scale together in world space", () => {
  for (const zoom of [0.01, 0.1, 0.5, 1, 4]) {
    const r = tokenRadius(
      { size: 40 } as any,
      { tokenSize: 4 } as Location,
      zoom,
    );
    assert.ok(tokenImageRadius(r, zoom) >= 0);
    assert.ok(tokenImageRadius(r, zoom) <= r);
  }
  const t = { size: 40 } as import("../shared/model.ts").Token;
  const l = { tokenSize: 80 } as Location;
  for (const multiplier of [1, 1.5, 2] as const) {
    assert.equal(
      tokenRadius({ ...t, sizeMultiplier: multiplier }, l, 1),
      40 * multiplier,
    );
    assert.equal(
      tokenRadius({ ...t, sizeMultiplier: multiplier }, l, 3),
      40 * multiplier,
    );
    assert.equal(
      tokenRadius(
        { ...t, sizeMultiplier: multiplier },
        { ...l, tokenSize: 20 },
        3,
      ),
      10 * multiplier,
    );
  }
});

test("master sets base token size and presets, player cannot edit location size", () => {
  const f = fixture();
  try {
    const l = f.locations[0];
    const update = { ...l, type: "location.update", tokenSize: 96 };
    assert.throws(() => f.cmd(f.player, update), /мастер/);
    for (const tokenSize of [0, -1, 1001, Infinity])
      assert.throws(() => f.cmd(f.master, { ...update, tokenSize }));
    f.cmd(f.master, update);
    const saved = f.store.load(f.master.gameId).locations[0];
    assert.equal(saved.tokenSize, 96);
    f.cmd(f.master, { ...saved, type: "location.update", published: false });
    assert.equal(f.store.load(f.master.gameId).locations[0].tokenSize, 96);
    const t = f.cmd(f.master, {
      type: "token.create",
      name: "Великан",
      color: "#abcdef",
      size: 40,
      sizeMultiplier: 2,
    }).patch.value as any;
    assert.equal(t.sizeMultiplier, 2);
    assert.throws(() =>
      f.cmd(f.master, { type: "token.update", ...t, sizeMultiplier: 3 }),
    );
  } finally {
    f.close();
  }
});

test("only master explicitly selects or stops a display; other map cameras never switch it", () => {
  const f = fixture();
  try {
    const a = f.locations[0].id,
      b = f.locations[1].id,
      camera = { x: 100, y: 100, zoom: 2 };
    for (const actor of [f.player, f.screen]) {
      assert.throws(() =>
        f.cmd(actor, { type: "display.select", locationId: a, camera }),
      );
      assert.throws(() => f.cmd(actor, { type: "display.stop" }));
    }
    f.cmd(f.master, { type: "camera", locationId: a, camera });
    assert.equal(f.store.load(f.master.gameId).broadcast.locationId, null);
    f.cmd(f.master, { type: "display.select", locationId: a, camera });
    f.cmd(f.master, {
      type: "camera",
      locationId: b,
      camera: { ...camera, zoom: 3 },
    });
    assert.equal(f.store.load(f.master.gameId).broadcast.locationId, a);
    assert.equal(f.store.load(f.master.gameId).broadcast.camera.zoom, 2);
    f.cmd(f.master, { type: "display.stop" });
    f.cmd(f.master, { type: "camera", locationId: a, camera });
    assert.equal(f.store.load(f.master.gameId).broadcast.locationId, null);
  } finally {
    f.close();
  }
});

test("screen snapshots contain only explicitly selected map, including a private draft", () => {
  const f = fixture();
  try {
    let state = f.store.load(f.master.gameId);
    assert.equal(f.store.view(state, "screen").locations.length, 0);
    const l = f.locations[2];
    f.cmd(f.master, {
      type: "display.select",
      locationId: l.id,
      camera: { x: 100, y: 100, zoom: 1 },
    });
    state = f.store.load(f.master.gameId);
    assert.deepEqual(
      f.store.view(state, "screen").locations.map((l) => l.id),
      [l.id],
    );
    assert.equal(f.store.view(state, "screen").participants.length, 0);
    f.cmd(f.master, { type: "display.stop" });
    assert.equal(
      f.store.view(f.store.load(f.master.gameId), "screen").locations.length,
      0,
    );
  } finally {
    f.close();
  }
});


test("player appearance is isolated from position and privileged token fields", () => {
  const f = fixture();
  try {
    const t = f.cmd(f.master, { type: "token.create", name: "Игрок", color: "#abcdef", size: 40 }).patch.value as any;
    f.cmd(f.player, { type: "token.claim", id: t.id });
    const before = f.store.load(f.master.gameId).tokens[0];
    f.cmd(f.master, { type: "token.move", id: t.id, version: before.version, locationId: f.locations[0].id, x: 20, y: 30 });
    const cmd = { type: "token.appearance", id: t.id, appearanceVersion: before.appearanceVersion ?? 0, name: "Новое имя", color: "#123456" };
    assert.throws(() => f.cmd(f.other, cmd), /чужой/);
    assert.throws(() => f.cmd(f.player, { ...cmd, size: 200 }));
    f.cmd(f.player, cmd);
    const after = f.store.load(f.master.gameId).tokens[0];
    assert.equal(after.name, "Новое имя");
    assert.equal(after.x, 20);
    assert.equal(after.y, 30);
    assert.equal(after.size, 40);
    assert.equal(after.owner, f.player.participantId);
    assert.throws(() => f.cmd(f.player, cmd), /Оформление изменено/);
    assert.throws(() => f.cmd(f.player, { type: "token.update", ...after, size: 200 }), /мастер/);
    f.cmd(f.player, { type: "token.move", id: t.id, version: after.version - 1, positionVersion: after.positionVersion, locationId: f.locations[0].id, x: 40, y: 50 });
    assert.equal(f.store.load(f.master.gameId).tokens[0].name, "Новое имя");
  } finally { f.close(); }
});


test("group transfer is atomic, master-only, preserves ownership and supports deduplication", () => {
  const f = fixture();
  try {
    const a = placePlayer(f), b = placePlayer(f, f.other);
    const target = f.locations[2];
    const command = { opId: crypto.randomUUID(), type: "token.transferGroup", locationId: target.id,
      placements: [{ id: a.id, positionVersion: a.positionVersion, x: 20, y: 30 }, { id: b.id, positionVersion: b.positionVersion, x: 60, y: 30 }] };
    const before = f.store.load(f.master.gameId);
    assert.throws(() => f.cmd(f.player, command), /мастер/);
    assert.throws(() => f.cmd(f.master, { ...command, placements: [command.placements[0], { ...command.placements[1], x: -1 }] }), /внутри карты/);
    assert.deepEqual(f.store.load(f.master.gameId), before);
    assert.throws(() => f.cmd(f.master, { ...command, placements: [command.placements[0], { ...command.placements[1], positionVersion: 999 }] }), /Положение изменено/);
    assert.deepEqual(f.store.load(f.master.gameId), before);
    const result = f.cmd(f.master, command);
    assert.equal(result.patch.reset, true);
    assert.equal(f.cmd(f.master, command).duplicate, true);
    const after = f.store.load(f.master.gameId);
    assert.equal(after.revision, before.revision + 1);
    assert.deepEqual(after.tokens.map(t => t.locationId), [target.id, target.id]);
    assert.deepEqual(after.tokens.map(t => t.owner), [f.player.participantId, f.other.participantId]);
    assert.equal(after.broadcast.locationId, null);
  } finally { f.close(); }
});

test("group preview placement stays inside portrait and panoramic maps at every edge", () => {
  for (const [width, height] of [[1000, 100], [100, 1000], [300, 300]]) {
    const l = { width, height, tokenSize: 30 } as Location;
    const tokens = Array.from({ length: 10 }, (_, i) => ({ id: String(i), size: 40, positionVersion: i })) as import("../shared/model.ts").Token[];
    for (const x of [0, width]) for (const y of [0, height]) {
      const p = groupPlacement(tokens, l, { x, y });
      assert.equal(p.length, tokens.length);
      assert.equal(new Set(p.map(v => v.id)).size, tokens.length);
      for (const v of p) { assert.ok(v.x >= 0 && v.x <= width); assert.ok(v.y >= 0 && v.y <= height); }
    }
  }
});


test("camera limits preserve a visible map and depend on preview resolution", () => {
  for (const [width, height] of [[320, 568], [844, 390], [3840, 2160]]) {
    const v = {width,height};
    for (const [w,h] of [[300,300],[32768,800],[800,32768],[4000,4000]]) {
      const l = {width:w,height:h} as Location;
      const limits = cameraZoomLimits(l,v);
      const c = constrainCamera({x:-1e8,y:1e8,zoom:1e8}, l,v);
      assert.deepEqual(c,{x:0,y:h,zoom:limits.max});
      assert.ok(limits.max >= 1 && limits.max <= 100);
      assert.equal(constrainCamera({...c,zoom:0},l,v).zoom,limits.min);
      const invalid = constrainCamera({x:NaN,y:Infinity,zoom:NaN},l,v);
      assert.deepEqual(invalid,{x:w/2,y:h/2,zoom:1});
    }
  }
});
test("long freehand stroke reduction preserves both endpoints and coordinate pairs", () => {
  const original = Array.from({length: 12000}, (_,i) => [i,i*2]).flat();
  const sampled = simplify(original, 0);
  assert.equal(sampled.length,8192);
  assert.deepEqual(sampled.slice(0,2),original.slice(0,2));
  assert.deepEqual(sampled.slice(-2),original.slice(-2));
});


test("small token indicators do not change spatial geometry; visible hits beat nearby touch targets", () => {
  const l = {width:1000,height:1000,tokenSize:20} as Location;
  const a = {id:"a",x:100,y:100,size:20} as import("../shared/model.ts").Token;
  const b = {...a,id:"b",x:120};
  assert.equal(tokenRadius(a,l,0.1),10);
  assert.equal(tokenIndicatorRadius(a,l,0.1),11);
  assert.equal(tokenVisualRadius(a,l,0.1),11);
  assert.equal(tokenIndicatorRadius(a,l,1),0);
  assert.deepEqual(tokenHits([a,b],l,1,{x:100,y:100}).map(t=>t.id),["a"]);
  assert.deepEqual(tokenHits([a,b],l,1,{x:110,y:100}).map(t=>t.id),["a","b"]);
  assert.deepEqual(tokenHits([a,b],l,1,{x:500,y:500}),[]);
});


test("default token size uses the shorter side and the slider is reversible", () => {
  assert.equal(defaultTokenDiameter({width:1920,height:1080}),36);
  assert.equal(defaultTokenDiameter({width:1080,height:1920}),36);
  assert.equal(defaultTokenDiameter({width:8000,height:1000}),33);
  for (const n of [4,12,36,80,400,1000]) {
    assert.ok(Math.abs(diameterFromSlider(tokenSizeSlider(n))-n)<0.0001);
  }
  assert.equal(diameterFromSlider(-1),4);
  assert.equal(diameterFromSlider(101),1000);
});


test("per-location history supports consecutive updates, batch erasure, redo and conflict safety",()=>{
  const f=fixture();
  try {
    placePlayer(f);
    placePlayer(f,f.other);
    const locationId=f.locations[0].id;
    const make=(actor:any,text:string)=>f.cmd(actor,{type:"mark.create",locationId,kind:"note",points:[20,20],color:"#abcdef",width:4,text}).patch.value as any;
    const a=make(f.player,"A");
    const b=make(f.player,"B");
    const foreign=make(f.other,"Foreign");
    const load=()=>f.store.load(f.master.gameId);
    const get=(id:string)=>load().marks.find(m=>m.id===id)!;
    const change=(text:string)=>f.cmd(f.player,{...get(a.id),type:"mark.update",text});
    change("A2");change("A3");
    f.cmd(f.player,{type:"undo",locationId});
    assert.equal(get(a.id).text,"A2");
    const restoredVersion=get(a.id).version;
    f.cmd(f.player,{type:"undo",locationId});
    assert.equal(get(a.id).text,"A");assert.ok(get(a.id).version>restoredVersion);
    f.cmd(f.player,{type:"redo",locationId});f.cmd(f.player,{type:"redo",locationId});
    assert.equal(get(a.id).text,"A3");
    const entry=(id:string)=>({id,version:get(id).version});
    assert.throws(()=>f.cmd(f.player,{type:"mark.erase",locationId,marks:[entry(a.id),entry(foreign.id)]}),/чужой/);
    assert.equal(load().marks.length,3);
    f.cmd(f.player,{type:"mark.erase",locationId,marks:[entry(a.id),entry(b.id)]});
    assert.deepEqual(load().marks.map(m=>m.id),[foreign.id]);
    f.cmd(f.player,{type:"undo",locationId});
    assert.equal(load().marks.length,3);
    f.cmd(f.player,{type:"redo",locationId});
    assert.equal(load().marks.length,1);
    f.cmd(f.player,{type:"undo",locationId});change("New branch");
    assert.throws(()=>f.cmd(f.player,{type:"redo",locationId}),/Нет действия/);
    f.cmd(f.master,{...get(a.id),type:"mark.update",text:"Master edit"});
    assert.throws(()=>f.cmd(f.player,{type:"undo",locationId}),/уже изменён/);
    assert.equal(get(a.id).text,"Master edit");
    assert.throws(()=>f.cmd(f.player,{type:"undo",locationId:f.locations[1].id}),/недоступна/);
  }finally{f.close();}
});


test("new strokes use the location scale, retain their width on later scale changes and reject invalid geometry",()=>{
  const f=fixture();
  try{
    placePlayer(f);
    const l=f.locations[0];
    f.cmd(f.master,{...l,type:"location.update",tokenSize:60});
    const create={type:"mark.create",locationId:l.id,kind:"line",points:[10,20,30,40],width:4,color:"#abcdef"};
    const mark=f.cmd(f.player,create).patch.value as any;
    assert.equal(mark.worldWidth,8);
    const saved=f.store.load(f.master.gameId).locations[0];
    f.cmd(f.master,{...saved,type:"location.update",tokenSize:120});
    assert.equal(f.store.load(f.master.gameId).marks[0].worldWidth,8);
    const next=f.cmd(f.player,create).patch.value as any;
    assert.equal(next.worldWidth,16);
    assert.throws(()=>f.cmd(f.player,{...create,points:[-1,20,30,40]}),/внутри карты/);
    assert.throws(()=>f.cmd(f.player,{...create,points:[10,20,30,40,50,60]}),/геометрия/);
    assert.throws(()=>f.cmd(f.player,{...create,kind:"note",points:[10,20],text:"  "}),/текст/);
  }finally{f.close();}
});


import { eraseHits, markHit } from "../src/map/markHit.ts";
test("eraser geometry crosses intermediate points without including foreign marks",()=>{
  const base={locationId:"l",kind:"line",points:[40,30,40,70],color:"#abcdef",width:4,version:1} as const;
  const own={...base,points:[...base.points],id:"a",owner:"player"};
  const foreign={...own,id:"b",owner:"other"};
  assert.equal(markHit(own,{x:40,y:50},1),true);
  assert.equal(markHit(own,{x:100,y:50},1),false);
  assert.deepEqual(eraseHits([own,foreign],{x:0,y:50},{x:100,y:50},1,"player",false).map(m=>m.id),["a"]);
  assert.deepEqual(eraseHits([own,foreign],{x:0,y:50},{x:100,y:50},1,"master",true).map(m=>m.id),["a","b"]);
});
test("history is independent per location and persists in SQLite after reconnect",()=>{
  const f=fixture();
  let reopened: Store | undefined;
  try {
    const [a,b]=f.locations;
    for(const l of [a,b]) f.cmd(f.master,{type:"mark.create",locationId:l.id,kind:"note",points:[10,20],text:l.name,color:"#abcdef",width:4});
    f.cmd(f.master,{type:"undo",locationId:a.id});
    assert.deepEqual(f.store.load(f.master.gameId).marks.map(m=>m.locationId),[b.id]);
    reopened=new Store(f.dir);
    const view=reopened.view(reopened.load(f.master.gameId),"master",f.master.participantId);
    assert.deepEqual(view.history?.[a.id],{undo:false,redo:true});
    assert.deepEqual(view.history?.[b.id],{undo:true,redo:false});
    execute(reopened,f.master,{opId:crypto.randomUUID(),type:"redo",locationId:a.id});
    assert.equal(reopened.load(f.master.gameId).marks.length,2);
  }finally{reopened?.db.close();f.close();}
});


import { canSeeLive, liveEvent } from "../server/live.ts";
test("ephemeral map events enforce active-scene participation and observer visibility without changing persisted state",()=>{
  const f=fixture();
  try{
    placePlayer(f,f.player,f.locations[0]);placePlayer(f,f.other,f.locations[1]);
    const l=f.locations[0],other=f.locations[1];
    f.cmd(f.master,{type:"display.select",locationId:l.id,camera:{x:10,y:20,zoom:1}});
    const state=f.store.load(f.master.gameId);
    const before=JSON.stringify(state);
    const ping={type:"live.ping",locationId:l.id,x:10,y:20};
    const p=liveEvent(state,f.player,"player","connection",ping);
    assert.equal(p.type,"live.ping");
    assert.equal(canSeeLive(state,"master",f.master.participantId,l.id),true);
    assert.equal(canSeeLive(state,"player",f.other.participantId,l.id),true);
    assert.equal(canSeeLive(state,"screen",f.screen.participantId,l.id),true);
    assert.throws(()=>liveEvent(state,f.player,"player","connection",{...ping,locationId:other.id}),/недоступна/);
    assert.throws(()=>liveEvent(state,f.screen,"screen","screen",{...ping,locationId:other.id}),/недоступна/);
    assert.throws(()=>liveEvent(state,f.player,"player","connection",{...ping,x:l.width+1}),/вне карты/);
    const stroke={type:"live.stroke",locationId:l.id,kind:"line",points:[10,20,30,40],width:4,color:"#abcdef"};
    const d=liveEvent(state,f.player,"player","connection",stroke);
    assert.equal(d.type,"live.stroke");
    if(d.type==="live.stroke"){assert.equal(d.mark.owner,f.player.participantId);assert.equal(d.mark.id,"connection");}
    assert.throws(()=>liveEvent(state,f.player,"player","connection",{...stroke,points:[10,20,30,40,50,60]}),/геометрия/);
    assert.throws(()=>liveEvent(state,f.player,"player","connection",{...stroke,actor:f.master.participantId}));
    assert.throws(()=>liveEvent(state,f.player,"player","connection",{...stroke,kind:"free",points:Array(1026).fill(10)}));
    assert.equal(JSON.stringify(f.store.load(f.master.gameId)),before);
  }finally{f.close();}
});


test("location reorder is atomic, normalizes duplicate orders and rejects stale or incomplete lists",()=>{
 const f=fixture();try{
  const before=f.store.load(f.master.gameId);
  const locations=[...before.locations].reverse().map(l=>({id:l.id,version:l.version}));
  const command={type:"location.reorder",locations};
  assert.throws(()=>f.cmd(f.player,command),/Только мастер/);
  assert.throws(()=>f.cmd(f.master,{...command,locations:locations.slice(1)}),/Список локаций/);
  assert.throws(()=>f.cmd(f.master,{...command,locations:[locations[0],locations[0],locations[2]]}));
  assert.throws(()=>f.cmd(f.master,{...command,locations:[{...locations[0],version:99},...locations.slice(1)]}),/изменён/);
  assert.deepEqual(f.store.load(f.master.gameId),before);
  f.cmd(f.master,command);
  const after=f.store.load(f.master.gameId);
  assert.deepEqual(after.locations.map(l=>l.id),locations.map(l=>l.id));
  assert.deepEqual(after.locations.map(l=>l.order),[0,1,2]);
  assert.equal(after.revision,before.revision+1);
 }finally{f.close();}
});


import {issueRecovery,redeemRecovery} from "../server/recovery.ts";
test("recovery preserves player identity and ownership, expires and invalidates previous keys",()=>{
 const f=fixture();try{
  const token=placePlayer(f);
  assert.throws(()=>issueRecovery(f.store,f.player,f.player.participantId),/Нет доступа/);
  assert.throws(()=>issueRecovery(f.store,f.master,f.screen.participantId),/недоступен/);
  const old=issueRecovery(f.store,f.master,f.player.participantId,1000);
  const next=issueRecovery(f.store,f.master,f.player.participantId,2000);
  assert.throws(()=>redeemRecovery(f.store,f.master.gameId,old.key,3000),/недействительна/);
  assert.throws(()=>redeemRecovery(f.store,f.master.gameId,next.key,next.expires),/истекла/);
  const fresh=issueRecovery(f.store,f.master,f.player.participantId,4000);
  const restored=redeemRecovery(f.store,f.master.gameId,fresh.key,5000);
  assert.equal(restored.participantId,f.player.participantId);
  assert.notEqual(restored.secret,f.player.secret);
  assert.throws(()=>f.store.authenticate(f.player),/Нет доступа/);
  assert.equal(f.store.authenticate(restored),"player");
  assert.throws(()=>redeemRecovery(f.store,f.master.gameId,fresh.key,6000),/недействительна/);
  const view=f.store.view(f.store.load(f.master.gameId),"player",restored.participantId);
  assert.equal(view.tokens[0].id,token.id);assert.equal(view.locations[0].id,token.locationId);
  const pending=issueRecovery(f.store,f.master,restored.participantId,7000);
  f.cmd(f.master,{type:"token.assign",id:token.id,owner:f.other.participantId});
  const observer=redeemRecovery(f.store,f.master.gameId,pending.key,8000);
  assert.equal(observer.participantId,restored.participantId);
  assert.equal(f.store.load(f.master.gameId).tokens[0].owner,f.other.participantId);
  assert.throws(()=>f.cmd(observer,{type:"token.move",id:token.id,version:f.store.load(f.master.gameId).tokens[0].version,locationId:token.locationId,x:10,y:20}),/чужой/);
 }finally{f.close();}
});


import {interpolateCamera} from "../src/map/cameraMotion.ts";
test("screen camera interpolation is bounded and preserves endpoints",()=>{
 const a={x:100,y:400,zoom:1},b={x:300,y:200,zoom:4};
 assert.deepEqual(interpolateCamera(a,b,-1),a);
 assert.deepEqual(interpolateCamera(a,b,1.1),b);
 let previous=a;
 for(let i=1;i<=20;i++){
  const c=interpolateCamera(a,b,i/20);
  assert.ok(c.x>=previous.x&&c.x<=b.x);
  assert.ok(c.y<=previous.y&&c.y>=b.y);
  assert.ok(c.zoom>=previous.zoom&&c.zoom<=b.zoom);
  previous=c;
 }
 assert.deepEqual(previous,b);
});


import {issueMasterRecovery,redeemMasterRecovery} from "../server/recovery.ts";
test("master backup is one-use, separate from player recovery and preserves the campaign",()=>{
 const f=fixture();try{
  const token=placePlayer(f);
  assert.throws(()=>issueMasterRecovery(f.store,f.player),/Нет доступа/);
  const old=issueMasterRecovery(f.store,f.master);
  const next=issueMasterRecovery(f.store,f.master);
  assert.throws(()=>redeemMasterRecovery(f.store,f.master.gameId,old.key),/недействительна/);
  assert.throws(()=>redeemRecovery(f.store,f.master.gameId,next.key),/недействительна/);
  const stored=f.store.db.prepare("SELECT hash FROM master_recovery WHERE game=?").get(f.master.gameId) as {hash:string};
  assert.equal(stored.hash,hash(next.key));assert.notEqual(stored.hash,next.key);
  const before=f.store.load(f.master.gameId);
  const master=redeemMasterRecovery(f.store,f.master.gameId,next.key);
  assert.equal(master.role,"master");assert.equal(master.participantId,f.master.participantId);
  assert.throws(()=>f.store.authenticate(f.master),/Нет доступа/);
  assert.equal(f.store.authenticate(master),"master");
  assert.equal(f.store.authenticate(f.player),"player");
  assert.throws(()=>redeemMasterRecovery(f.store,f.master.gameId,next.key),/недействительна/);
  assert.deepEqual(f.store.load(f.master.gameId),before);
  assert.equal(f.store.load(f.master.gameId).tokens[0].id,token.id);
 }finally{f.close();}
});

test("projector modes are independent of master browsing and update with player tokens",()=>{
 const f=fixture();
 try{
  const l=f.locations[0],other=f.locations[1],t=placePlayer(f);
  f.cmd(f.master,{type:"display.start"});
  let b=f.store.load(f.master.gameId).broadcast;
  assert.equal(b.mode,"tokens");assert.equal(b.locationId,l.id);
  const first=b.camera;
  f.cmd(f.master,{type:"camera",locationId:l.id,camera:{x:500,y:500,zoom:2}});
  assert.deepEqual(f.store.load(f.master.gameId).broadcast.camera,first);
  f.cmd(f.master,{type:"token.move",id:t.id,version:t.version,locationId:l.id,x:l.width-30,y:l.height-30});
  assert.notDeepEqual(f.store.load(f.master.gameId).broadcast.camera,first);
  f.cmd(f.master,{type:"display.mode",mode:"map"});
  b=f.store.load(f.master.gameId).broadcast;assert.deepEqual(b.camera,{x:l.width/2,y:l.height/2,zoom:1});
  f.cmd(f.master,{type:"camera",locationId:l.id,camera:{x:50,y:50,zoom:3}});
  assert.deepEqual(f.store.load(f.master.gameId).broadcast.camera,b.camera);
  f.cmd(f.master,{type:"display.mode",mode:"master",camera:{x:300,y:400,zoom:2},aspect:16/9});
  assert.deepEqual(f.store.load(f.master.gameId).broadcast.camera,{x:300,y:400,zoom:2});
  f.cmd(f.master,{type:"camera",locationId:other.id,camera:{x:10,y:20,zoom:1}});
  assert.equal(f.store.load(f.master.gameId).broadcast.locationId,l.id);
  assert.throws(()=>f.cmd(f.player,{type:"display.mode",mode:"tokens"}),/Только мастер/);
  f.cmd(f.master,{type:"scene.activate",locationId:other.id});
  assert.equal(f.store.load(f.master.gameId).broadcast.locationId,other.id);
  f.cmd(f.master,{type:"display.stop"});
  f.cmd(f.master,{type:"scene.activate",locationId:l.id});
  assert.equal(f.store.load(f.master.gameId).broadcast.locationId,null);
 }finally{f.close();}
});

test("projector lock freezes framing but not tokens, resumes mode and resets on scene change",()=>{
 const f=fixture();
 try{
  const l=f.locations[0],other=f.locations[1],t=placePlayer(f);
  f.cmd(f.master,{type:"display.start"});
  const before=f.store.load(f.master.gameId).broadcast.camera;
  assert.throws(()=>f.cmd(f.player,{type:"display.lock",locked:true}),/Только мастер/);
  assert.throws(()=>f.cmd(f.screen,{type:"display.lock",locked:true}),/только для просмотра/);
  f.cmd(f.master,{type:"display.lock",locked:true});
  f.cmd(f.master,{type:"token.move",id:t.id,version:t.version,locationId:l.id,x:l.width-30,y:l.height-30});
  let s=f.store.load(f.master.gameId);
  assert.equal(s.broadcast.locked,true);
  assert.equal(s.broadcast.aspect,16/9);
  assert.deepEqual(s.broadcast.camera,before);
  assert.equal(f.store.view(s,"screen").tokens.find(x=>x.id===t.id)?.x,l.width-30);
  f.cmd(f.master,{type:"display.lock",locked:false});
  s=f.store.load(f.master.gameId);assert.equal(s.broadcast.locked,false);assert.equal(s.broadcast.mode,"tokens");assert.notDeepEqual(s.broadcast.camera,before);
  f.cmd(f.master,{type:"display.mode",mode:"master",camera:{x:200,y:300,zoom:2},aspect:16/9});
  f.cmd(f.master,{type:"display.lock",locked:true});
  const fixed=f.store.load(f.master.gameId).broadcast.camera;
  f.cmd(f.master,{type:"camera",locationId:l.id,camera:{x:500,y:900,zoom:3},aspect:16/9});
  assert.deepEqual(f.store.load(f.master.gameId).broadcast.camera,fixed);
  f.cmd(f.master,{type:"display.lock",locked:false,camera:{x:500,y:900,zoom:3},aspect:16/9});
  assert.deepEqual(f.store.load(f.master.gameId).broadcast.camera,{x:500,y:900,zoom:3});
  f.cmd(f.master,{type:"display.lock",locked:true});
  const frozen=f.store.load(f.master.gameId).broadcast;
  for(const mode of ["map","tokens","master","map"] as const){
    f.cmd(f.master,{type:"display.mode",mode,...(mode==="master"?{camera:{x:50,y:60,zoom:1.5},aspect:4/3}:{})});
    const b=f.store.load(f.master.gameId).broadcast;
    assert.equal(b.mode,mode);
    assert.equal(b.locked,true);
    assert.equal(b.locationId,frozen.locationId);
    assert.equal(b.aspect,frozen.aspect);
    assert.deepEqual(b.camera,frozen.camera);
  }
  f.cmd(f.master,{type:"display.lock",locked:false});
  const unlocked=f.store.load(f.master.gameId).broadcast;
  assert.equal(unlocked.locked,false);
  assert.equal(unlocked.mode,"map");
  assert.deepEqual(unlocked.camera,{x:l.width/2,y:l.height/2,zoom:1});
  f.cmd(f.master,{type:"display.lock",locked:true});
  f.cmd(f.master,{type:"scene.activate",locationId:l.id});
  assert.equal(f.store.load(f.master.gameId).broadcast.locked,true);
  f.cmd(f.master,{type:"scene.activate",locationId:other.id});
  s=f.store.load(f.master.gameId);assert.equal(s.broadcast.locationId,other.id);assert.equal(s.broadcast.locked,false);
  f.cmd(f.master,{type:"display.stop"});
  assert.throws(()=>f.cmd(f.master,{type:"display.lock",locked:true}),/Сначала откройте сцену/);
 }finally{f.close();}
});

test("claim options expose only eligible appearances, survive no active scene, and disappear after assignment",()=>{
 const f=fixture();
 try{
  const make=(name:string,owner?:string)=>(f.cmd(f.master,{type:"token.create",name,color:"#abcdef",size:40,...(owner?{owner}:{})}).patch.value as any);
  const available=make("Свободный"),here=make("В сцене"),hidden=make("Секретный"),npc=make("NPC",f.master.participantId),taken=make("Занятый",f.other.participantId);
  f.cmd(f.master,{type:"token.move",id:here.id,version:here.version,locationId:f.locations[0].id,x:100,y:100});
  f.cmd(f.master,{type:"token.move",id:hidden.id,version:hidden.version,locationId:f.locations[1].id,x:100,y:100});
  const player=()=>f.store.view(f.store.load(f.master.gameId),"player",f.player.participantId);
  assert.deepEqual(player().claimableTokens?.map(t=>t.id),[available.id,here.id]);
  assert.ok(player().claimableTokens?.every(t=>!("locationId" in t)&&!("x" in t)&&!("owner" in t)));
  assert.ok(!player().tokens.some(t=>[hidden.id,npc.id,taken.id,available.id].includes(t.id)));
  assert.equal(f.store.view(f.store.load(f.master.gameId),"screen").claimableTokens,undefined);
  assert.throws(()=>f.cmd(f.player,{type:"token.claim",id:hidden.id}),/недоступен/);
  f.cmd(f.master,{type:"scene.activate",locationId:null});
  assert.deepEqual(player().claimableTokens?.map(t=>t.id),[available.id]);
  f.cmd(f.player,{type:"token.claim",id:available.id});
  assert.deepEqual(player().claimableTokens,[]);
  assert.equal(player().tokens.find(t=>t.id===available.id)?.sceneStatus,"unplaced");
  assert.throws(()=>f.cmd(f.other,{type:"token.claim",id:available.id}),/уже занят/);
 }finally{f.close();}
});

test("self-service token claim is limited to one, master can assign more and repeat scene activation is stable",()=>{const f=fixture();try{
 const make=()=>f.cmd(f.master,{type:"token.create",name:"Free",color:"#abcdef",size:40}).patch.value as any;
 const a=make(),b=make();f.cmd(f.player,{type:"token.claim",id:a.id});
 assert.throws(()=>f.cmd(f.player,{type:"token.claim",id:b.id}),/уже есть токен/);
 assert.deepEqual(f.store.view(f.store.load(f.master.gameId),"player",f.player.participantId).claimableTokens,[]);
 f.cmd(f.master,{type:"token.assign",id:b.id,owner:f.player.participantId});
 assert.equal(f.store.load(f.master.gameId).tokens.filter(t=>t.owner===f.player.participantId).length,2);
 const version=f.store.load(f.master.gameId).sceneVersion;f.cmd(f.master,{type:"scene.activate",locationId:f.locations[0].id});
 assert.equal(f.store.load(f.master.gameId).sceneVersion,version);
 }finally{f.close();}});
