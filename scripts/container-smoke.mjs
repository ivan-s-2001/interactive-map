import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import sharp from "sharp";
const container = "near-smoke-" + process.pid,
  volume = container + "-data",
  port = process.env.SMOKE_PORT ?? "3109",
  origin = "http://127.0.0.1:" + port;
const docker = (...args) => {
  const r = spawnSync("docker", args, { encoding: "utf8" });
  if (r.status !== 0) throw Error(r.stderr || r.stdout);
  return r.stdout.trim();
};
const ready = async () => {
  for (let n = 0; n < 30; n++) {
    try {
      if ((await fetch(origin + "/api/health")).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw Error("Container did not become ready");
};
try {
  docker(
    "run",
    "-d",
    "--name",
    container,
    "-p",
    `127.0.0.1:${port}:3001`,
    "-v",
    volume + ":/data",
    "interactive-map:test",
  );
  await ready();
  const created = await fetch(origin + "/api/games", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Container smoke" }),
  });
  assert.equal(created.status, 200);
  const { auth } = await created.json(),
    headers = {
      Authorization:
        "Bearer " + Buffer.from(JSON.stringify(auth)).toString("base64url"),
    };
  const image = await sharp({
      create: { width: 40, height: 160, channels: 3, background: "#567867" },
    })
      .png()
      .toBuffer(),
    form = new FormData();
  form.append("image", new Blob([new Uint8Array(image)]), "map.png");
  form.append("name", "Smoke map");
  const uploaded = await fetch(origin + "/api/upload", {
    method: "POST",
    headers,
    body: form,
  });
  assert.equal(uploaded.status, 200);
  const map = await uploaded.json();
  assert.equal(map.height, 160);
  docker("restart", container);
  await ready();
  const state = await (await fetch(origin + "/api/state", { headers })).json();
  assert.equal(state.locations[0].id, map.id);
  assert.equal((await fetch(origin + map.image, { headers })).status, 200);
  assert.equal((await fetch(origin + "/manifest.webmanifest")).status, 200);
  console.log(
    "Docker: startup, native image processing, SQLite restart, private media and PWA manifest OK",
  );
} finally {
  spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  spawnSync("docker", ["volume", "rm", volume], { stdio: "ignore" });
}
