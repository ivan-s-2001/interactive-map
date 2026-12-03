import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, cpSync, existsSync } from "node:fs";
import path from "node:path";
const source = path.resolve(process.env.DATA_DIR ?? "data"),
  target = path.resolve(
    process.argv[2] ??
      `backup-${new Date().toISOString().replaceAll(":", "-")}`,
  );
mkdirSync(target, { recursive: true });
const db = new DatabaseSync(path.join(source, "games.sqlite"));
try {
  await backup(db, path.join(target, "games.sqlite")); // SQLite online backup includes committed WAL data.
  // Assets are immutable and written before their database records. Copying after the snapshot is safe.
  if (existsSync(path.join(source, "images")))
    cpSync(path.join(source, "images"), path.join(target, "images"), {
      recursive: true,
    });
} finally {
  db.close();
}
console.log(target);
