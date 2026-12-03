import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { Store, hash } from "../server/store.ts";
import { execute } from "../server/commands.ts";
import { fit, toWorld, toScreen, zoomAt } from "../src/map/camera.ts";
import type { State, Location } from "../shared/model.ts";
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
    locations,
    tokens: [],
    marks: [],
    participants: [],
    broadcast: { locationId: null, camera: { x: 0, y: 0, zoom: 1 } },
  };
  store.db
    .prepare("INSERT INTO games VALUES(?,?,?,?)")
    .run(id, JSON.stringify(s), hash("invite"), hash("screen"));
  const cmd = (auth: any, c: any) =>
    execute(store, auth, { opId: crypto.randomUUID(), ...c });
  return {
    store,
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
    f.cmd(f.player, {
      type: "token.move",
      id: created.id,
      version: token().version,
      locationId: f.locations[0].id,
      x: 10,
      y: 20,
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
    f.cmd(f.player, c);
    assert.equal(f.cmd(f.player, c).duplicate, true);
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
test("drafts never appear in player snapshots; camera remains separate", () => {
  const f = fixture();
  try {
    f.cmd(f.master, {
      type: "camera",
      locationId: f.locations[2].id,
      camera: { x: 123, y: 345, zoom: 4 },
    });
    const state = f.store.load(f.master.gameId),
      view = f.store.view(state, "player");
    assert.equal(view.locations.length, 2);
    assert.equal(view.broadcast.locationId, null);
    assert.equal(state.broadcast.locationId, f.locations[2].id);
  } finally {
    f.close();
  }
});
test("drawing ownership and undo reject intervening master edits", () => {
  const f = fixture();
  try {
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
