import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import WebSocket from "ws";
import sharp from "sharp";
const base = process.argv[2]?.replace(/\/$/, "");
const imagePath = process.argv[3];
const origin = new URL(base);
assert.ok(origin.protocol === "https:" || (origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)), "Use HTTPS, or HTTP on loopback for local checks");
const headers = (a) =>
  a
    ? {
        Authorization:
          "Bearer " + Buffer.from(JSON.stringify(a)).toString("base64url"),
      }
    : {};
async function request(path, body, a, expected = 200) {
  const r = await fetch(base + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...headers(a),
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
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json();
  assert.equal(r.status, expected, data.error);
  return data;
}
const command = async (a, c, status = 200) => {
  const state = await request("state", undefined, a);
  return request("command", { opId: crypto.randomUUID(), sceneVersion: state.sceneVersion ?? 0, ...c }, a, status);
};
const clients = [];
async function connect(a) {
  const ticket = await request("ticket", {}, a);
  const ws = new WebSocket(
    base.replace(/^http/, "ws") + "/ws?ticket=" + ticket.ticket,
    { headers: { Origin: base }, handshakeTimeout: 10000 },
  );
  const messages = [];
  ws.on("message", (d) => messages.push(JSON.parse(d.toString())));
  clients.push(ws);
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  return { ws, messages };
}
async function receive(client, predicate) {
  const existing = client.messages.find(predicate);
  if (existing) return existing;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      client.ws.off("message", onMessage);
      reject(Error("WebSocket update timeout"));
    }, 10000);
    function onMessage() {
      const result = client.messages.find(predicate);
      if (result) {
        clearTimeout(timeout);
        client.ws.off("message", onMessage);
        resolve(result);
      }
    }
    client.ws.on("message", onMessage);
  });
}
try {
  assert.equal((await request("health")).ok, true);
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<html lang="ru"/);
  const game = await request("games", { name: "Проверка развёртывания" }),
    master = game.auth;
  const player = (
    await request("join", {
      gameId: master.gameId,
      key: game.invite,
      role: "player",
      name: "Проверка игрока",
    })
  ).auth;
  const screen = (
    await request("join", {
      gameId: master.gameId,
      key: game.screen,
      role: "screen",
    })
  ).auth;
  const source = await readFile(imagePath);
  const dimensions = await sharp(source).rotate().toBuffer({ resolveWithObject: true });
  const form = new FormData();
  form.append(
    "image",
    new Blob([source], { type: "image/jpeg" }),
    "village.jpg",
  );
  form.append("name", "Деревня");
  const location = await request("upload", form, master);
  assert.equal(location.width, dimensions.info.width);
  assert.equal(location.height, dimensions.info.height);
  await command(master, {
    ...location,
    type: "location.update",
    published: true,
    tokenSize: 96,
  });
  const npc = (
    await command(master, {
      type: "token.create",
      name: "Стражник",
      color: "#0066d6",
      size: 40,
      sizeMultiplier: 2,
      owner: master.participantId,
    })
  ).patch.value;
  const token = (
    await command(master, {
      type: "token.create",
      name: "Игрок",
      color: "#31a587",
      size: 40,
      sizeMultiplier: 1.5,
      owner: null,
    })
  ).patch.value;
  await command(player, { type: "token.claim", id: token.id });
  await command(master, {
    type: "display.select",
    locationId: location.id,
    camera: { x: 1200, y: 700, zoom: 1 },
  });
  const placed = await command(master, {
    type: "token.move", id: token.id, version: 2,
    locationId: location.id, x: 100, y: 100,
  });
  const p = await connect(player),
    s = await connect(screen);
  const move = await command(player, {
    type: "token.move",
    id: token.id,
    version: placed.patch.value.version,
    locationId: location.id,
    x: 1000,
    y: 700,
  });
  const playerState = await receive(p, m => m.type === "snapshot" && m.state.revision >= move.patch.revision);
  assert.equal(playerState.state.tokens.find(t => t.id === token.id).x, 1000);
  const screenMove = await receive(s, m => m.type === "snapshot" && m.state.revision >= move.patch.revision);
  assert.equal(screenMove.state.tokens.find(t => t.id === token.id).x, 1000);
  assert.equal(screenMove.state.tokens.find(t => t.id === token.id).sizeMultiplier, 1.5);
  await command(
    player,
    {
      type: "token.move",
      id: npc.id,
      version: 1,
      locationId: location.id,
      x: 20,
      y: 20,
    },
    400,
  );
  await command(
    player,
    { ...location, type: "location.update", tokenSize: 200 },
    400,
  );
  const cam = await command(master, {
    type: "camera",
    locationId: location.id,
    camera: { x: 1200, y: 700, zoom: 2 },
  });
  assert.equal(
    (
      await receive(
        s,
        (m) => m.type === "patch" && m.patch.revision === cam.patch.revision,
      )
    ).patch.broadcast.camera.zoom,
    2,
  );
  const note = await command(player, {
    type: "mark.create",
    locationId: location.id,
    kind: "note",
    points: [500, 500],
    color: "#0066d6",
    width: 4,
    text: "Здесь",
  });
  await receive(
    s,
    (m) => m.type === "snapshot" && m.state.revision >= note.patch.revision,
  );
  const image = await fetch(base + location.image, {
    headers: headers(player),
  });
  assert.equal(image.status, 200);
  assert.match(image.headers.get("content-type"), /image\/webp/);
  assert.ok((await image.arrayBuffer()).byteLength > 1000);
  if (process.env.CHECK_RESTART === "1") {
    await promisify(execFile)(
      "ssh",
      [
        "-o",
        "BatchMode=yes",
        "-o",
        "ConnectTimeout=10",
        "quickshift",
        "systemctl restart interactmap",
      ],
      { timeout: 45000 },
    );
    let state;
    for (let i = 0; i < 15; i++) {
      try {
        state = await request("state", undefined, player);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    assert.equal(state.tokens.find((t) => t.id === token.id).x, 1000);
    assert.equal(state.locations[0].tokenSize, 96);
    assert.equal(state.marks[0].text, "Здесь");
  }
  console.log(
    "PASS: upload/WebP, master/player/screen roles, token presets, permissions, WebSocket token/note/camera sync" +
      (process.env.CHECK_RESTART === "1" ? ", persisted service restart" : ""),
  );
} finally {
  for (const ws of clients) ws.terminate();
}
