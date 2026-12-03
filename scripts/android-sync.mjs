import { spawnSync } from "node:child_process";
const url = process.env.CAP_SERVER_URL;
if (!url || !/^https:\/\/[^/]+\/?$/.test(url)) {
  console.error(
    "Укажите HTTPS-адрес вашего сервера: CAP_SERVER_URL=https://map.example.org npm run android:sync",
  );
  process.exit(1);
}
for (const args of [
  ["run", "build"],
  ["exec", "cap", "sync", "android"],
]) {
  const r = spawnSync("npm", args, { stdio: "inherit", env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
