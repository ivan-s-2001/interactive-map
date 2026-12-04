import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";
import { createApp } from "../server/index.ts";

test("deployment smoke script follows the current HTTP and WebSocket protocol", { timeout: 30000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "near-release-"));
  const webDir = join(dir, "web");
  await mkdir(webDir);
  await writeFile(join(webDir, "index.html"), '<!doctype html><html lang="ru"><title>Test</title></html>');
  const app = createApp(dir, webDir);
  try {
    app.server.listen(0, "127.0.0.1");
    await once(app.server, "listening");
    const address = app.server.address();
    assert.ok(address && typeof address !== "string");
    const image = join(dir, "map.jpg");
    await sharp({ create: { width: 2560, height: 1440, channels: 3, background: "#567867" } }).jpeg().toFile(image);
    const result = await promisify(execFile)(process.execPath, ["scripts/check-deployment.mjs", `http://127.0.0.1:${address.port}`, image], { timeout: 20000 });
    assert.match(result.stdout, /PASS:/);
  } finally {
    for (const ws of app.wss.clients) ws.terminate();
    await new Promise<void>(resolve => app.server.close(() => resolve()));
    await rm(dir, { recursive: true, force: true });
  }
});
