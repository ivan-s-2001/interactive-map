import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test(
  "server entry point starts with native Node TypeScript as deployed",
  { timeout: 10000 },
  async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "near-start-"));
    const child = spawn(
      process.execPath,
      ["server/index.ts"],
      {
        env: { ...process.env, PORT: "0", DATA_DIR: dir },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    try {
      const output = await new Promise<string>((resolve, reject) => {
        let output = "";
        child.stdout.on("data", (data) => {
          output += data.toString();
          if (output.includes("Карта: http://localhost:")) resolve(output);
        });
        child.once("error", reject);
        child.once("exit", (code) =>
          reject(Error("Server exited before listening: " + code)),
        );
      });
      assert.match(output, /Карта: http:\/\/localhost:/);
    } finally {
      if (child.exitCode === null) {
        const stopped = new Promise((resolve) => child.once("exit", resolve));
        child.kill();
        await stopped;
      }
      await rm(dir, { recursive: true, force: true });
    }
  },
);
