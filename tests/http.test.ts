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
      request("command", { opId: crypto.randomUUID(), ...c }, a);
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
      assert.equal((await request("state", undefined, player)).data.locations.length, 0);
      assert.equal((await send(master, { type: "token.move", id: token.id, version: 2, locationId: l.id, x: 20, y: 30 })).status, 200);
      assert.equal((await request("state", undefined, player)).data.locations[0].id, l.id);
      assert.equal((await fetch(base + l.image, { headers: header(player) })).status, 200);
      const move = {
        opId: crypto.randomUUID(),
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
          assert.deepEqual(state.locations.map((l: any) => l.id), [draft.id]);
          assert.equal(state.tokens[0].id, token.id);
          assert.equal(state.tokens[0].x, 20);
          assert.equal(state.marks.length, 0);
          assert.equal(state.broadcast.locationId, null);
        }
      }
      assert.equal((await fetch(base + l.image, { headers: header(player) })).status, 400);
      assert.equal((await fetch(base + draft.image, { headers: header(player) })).status, 200);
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
