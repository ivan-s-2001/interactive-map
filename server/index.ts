import express from "express";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import multer from "multer";
import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { Store, secret, hash } from "./store.ts";
import { execute } from "./commands.ts";
import type { Auth, State, Role, Patch } from "../shared/model.ts";
export function createApp(dir = process.env.DATA_DIR ?? "data") {
  const store = new Store(dir),
    app = express(),
    server = createServer(app),
    wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
  const clients = new Map<
    WebSocket,
    { auth: Auth; role: Role; alive: boolean }
  >();
  const tickets = new Map<
    string,
    { auth: Auth; role: Role; expires: number }
  >();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "150kb" }));
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; script-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors 'self'; object-src 'none'",
    );
    if (
      req.headers.origin &&
      req.headers.origin !== `${req.protocol}://${req.headers.host}` &&
      req.headers.origin !== process.env.PUBLIC_ORIGIN
    )
      return res.status(403).json({ error: "Недопустимый источник" });
    next();
  });
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
  const limits = new Map<string, { count: number; until: number }>();
  app.use("/api", (req, res, next) => {
    const key = req.ip ?? "unknown";
    let l = limits.get(key);
    if (!l || l.until < Date.now()) {
      l = { count: 0, until: Date.now() + 60000 };
      limits.set(key, l);
    }
    if (++l.count > 240)
      return res
        .status(429)
        .json({ error: "Слишком много запросов. Подождите минуту" });
    next();
  });
  const wrap = (fn: any) => (req: any, res: any, next: any) =>
    Promise.resolve()
      .then(() => fn(req, res))
      .catch(next);
  const auth = (req: any) => {
    const h = req.headers.authorization;
    if (typeof h !== "string" || !h.startsWith("Bearer "))
      throw Error("Нет доступа");
    const a = JSON.parse(
      Buffer.from(h.slice(7), "base64url").toString(),
    ) as Auth;
    const role = store.authenticate(a);
    return { a, role };
  };
  const snapshot = (ws: WebSocket) => {
    const c = clients.get(ws)!;
    ws.send(
      JSON.stringify({
        type: "snapshot",
        state: store.view(
          {
            ...store.load(c.auth.gameId),
            participants: presence(c.auth.gameId),
          },
          c.role,
        ),
      }),
    );
  };
  const presence = (gameId: string) => {
    const s = store.load(gameId);
    const online = new Set(
      [...clients.values()]
        .filter((c) => c.auth.gameId === gameId)
        .map((c) => c.auth.participantId),
    );
    return s.participants.map((p) => ({ ...p, online: online.has(p.id) }));
  };
  const publish = (gameId: string, p?: Patch) => {
    for (const [ws, c] of clients) {
      if (c.auth.gameId !== gameId || ws.readyState !== WebSocket.OPEN)
        continue;
      if (!p) {
        ws.send(
          JSON.stringify({
            type: "presence",
            participants: c.role === "screen" ? [] : presence(gameId),
          }),
        );
        continue;
      }
      if (p.reset) {
        snapshot(ws);
        continue;
      }
      if (p.collection) {
        const s = store.load(gameId);
        const raw = p.value as any;
        const locationId =
          p.collection === "locations" ? p.id : raw?.locationId;
        if (
          c.role !== "master" &&
          p.collection !== "tokens" &&
          locationId &&
          !store.view(s, c.role).locations.some((l) => l.id === locationId)
        ) {
          // revision still advances without revealing draft objects
          ws.send(
            JSON.stringify({ type: "patch", patch: { revision: p.revision } }),
          );
          continue;
        }
      }
      const safe = c.role === "master" ? p : { ...p };
      if (c.role !== "master" && safe.collection === "tokens" && safe.value) {
        safe.value = store
          .view(store.load(gameId), c.role)
          .tokens.find((t) => t.id === safe.id);
        if (!safe.value) safe.deleted = true;
      }
      if (
        c.role === "player" &&
        safe.broadcast?.locationId &&
        !store
          .load(gameId)
          .locations.some(
            (l) => l.id === safe.broadcast!.locationId && l.published,
          )
      )
        safe.broadcast = { ...safe.broadcast, locationId: null };
      ws.send(JSON.stringify({ type: "patch", patch: safe }));
    }
  };
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.post(
    "/api/games",
    wrap((req: any, res: any) => {
      const name = z.string().trim().min(1).max(80).parse(req.body.name);
      const gameId = crypto.randomUUID(),
        invite = secret(),
        screen = secret();
      const a = store.identity(gameId, "master");
      const s: State = {
        id: gameId,
        name,
        revision: 0,
        locations: [],
        tokens: [],
        marks: [],
        participants: [{ id: a.participantId, name: "Мастер", role: "master" }],
        broadcast: { locationId: null, camera: { x: 0, y: 0, zoom: 1 } },
      };
      store.db
        .prepare("INSERT INTO games VALUES(?,?,?,?)")
        .run(gameId, JSON.stringify(s), hash(invite), hash(screen));
      res.json({ auth: a, invite, screen, state: s });
    }),
  );
  app.post(
    "/api/join",
    wrap((req: any, res: any) => {
      const b = z
        .object({
          gameId: z.string().uuid(),
          key: z.string().min(20).max(100),
          role: z.enum(["player", "screen"]),
          name: z.string().trim().min(1).max(40).optional(),
        })
        .parse(req.body);
      const r = store.db
        .prepare("SELECT invite,screen FROM games WHERE id=?")
        .get(b.gameId) as any;
      if (!r || r[b.role === "screen" ? "screen" : "invite"] !== hash(b.key))
        throw Error("Ссылка недействительна");
      const a = store.identity(b.gameId, b.role);
      const s = store.load(b.gameId);
      if (b.role === "player") {
        if (s.participants.length >= 100)
          throw Error("Достигнут лимит участников");
        s.participants.push({
          id: a.participantId,
          name: b.name ?? "Игрок",
          role: "player",
        });
        store.save(s);
      }
      publish(b.gameId);
      res.json({ auth: a, state: store.view(s, b.role) });
    }),
  );
  app.get(
    "/api/state",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      res.json(store.view(store.load(a.gameId), role));
    }),
  );
  app.post(
    "/api/ticket",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      const ticket = secret();
      tickets.set(ticket, { auth: a, role, expires: Date.now() + 30000 });
      res.json({ ticket });
    }),
  );
  app.post(
    "/api/command",
    wrap((req: any, res: any) => {
      const { a } = auth(req);
      const result = execute(store, a, req.body);
      if (!result.duplicate) publish(a.gameId, result.patch);
      res.json(result);
    }),
  );
  // A new invitation does not replace existing identities. Ownership can be reassigned by the master.
  app.post(
    "/api/invitations",
    wrap((req: any, res: any) => {
      const { a, role } = auth(req);
      if (role !== "master") throw Error("Только мастер");
      const invite = secret(),
        screen = secret();
      store.db
        .prepare("UPDATE games SET invite=?,screen=? WHERE id=?")
        .run(hash(invite), hash(screen), a.gameId);
      res.json({ invite, screen });
    }),
  );
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 40 * 1024 * 1024, files: 1 },
  }).single("image");
  app.post(
    "/api/upload",
    (req: any, res: any, next: any) => {
      try {
        const { a, role } = auth(req);
        if (
          role === "screen" ||
          (role !== "master" && (req.query.kind !== "token" ||
            !store.load(a.gameId).tokens.some(t => t.owner === a.participantId)))
        )
          throw Error("Нет доступа");
        req.identity = { a, role };
        upload(req, res, next);
      } catch (e) {
        next(e);
      }
    },
    wrap(async (req: any, res: any) => {
      const { a } = req.identity;
      if (!req.file) throw Error("Выберите изображение");
      const image = sharp(req.file.buffer, {
        limitInputPixels: 100_000_000,
        animated: false,
      });
      const meta = await image.metadata();
      if (
        !["jpeg", "png", "webp", "avif", "heif", "tiff"].includes(
          meta.format ?? "",
        )
      )
        throw Error("Поддерживаются PNG, JPEG, WebP, AVIF, TIFF");
      if (
        !meta.width ||
        !meta.height ||
        meta.width > 32768 ||
        meta.height > 32768
      )
        throw Error(
          "Слишком большое изображение (до 32768 пикселей по стороне)",
        );
      const asset = crypto.randomUUID(),
        folder = path.join(dir, "images", a.gameId);
      await mkdir(folder, { recursive: true });
      // Keep the original bytes for backups; serve bounded decoded previews to mobile clients.
      const { writeFile } = await import("node:fs/promises");
      await writeFile(path.join(folder, asset + ".original"), req.file.buffer);
      const previewScale = Math.min(
        1,
        8192 / meta.width,
        8192 / meta.height,
        Math.sqrt(16_000_000 / (meta.width * meta.height)),
      );
      await image
        .clone()
        .resize({
          width:
            req.query.kind === "token"
              ? 512
              : Math.max(1, Math.round(meta.width * previewScale)),
          height:
            req.query.kind === "token"
              ? 512
              : Math.max(1, Math.round(meta.height * previewScale)),
          fit: req.query.kind === "token" ? "cover" : "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 90 })
        .toFile(path.join(folder, asset + ".webp"));
      await image
        .clone()
        .resize(320, 220, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 75 })
        .toFile(path.join(folder, asset + "-thumb.webp"));
      const url = `/media/${a.gameId}/${asset}.webp`;
      if (req.query.kind === "token") return res.json({ image: url });
      const s = store.load(a.gameId);
      const l = {
        id: crypto.randomUUID(),
        name: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .parse(req.body.name || "Новая локация"),
        image: url,
        thumbnail: `/media/${a.gameId}/${asset}-thumb.webp`,
        width: meta.width,
        height: meta.height,
        tokenSize: Math.max(12, Math.min(400, Math.round(meta.width / 30))),
        published: false,
        order: s.locations.length,
        version: 1,
      };
      s.locations.push(l);
      s.revision++;
      store.save(s);
      publish(s.id, {
        revision: s.revision,
        collection: "locations",
        id: l.id,
        value: l,
      });
      res.json(l);
    }),
  );
  app.get(
    "/media/:game/:file",
    wrap(async (req: any, res: any) => {
      const { a, role } = auth(req);
      if (
        a.gameId !== req.params.game ||
        !/^[a-f0-9-]+(?:-thumb)?\.webp$/.test(req.params.file)
      )
        throw Error("Нет доступа");
      const s = store.load(a.gameId);
      const url = `/media/${a.gameId}/${req.params.file}`;
      const base = url.replace("-thumb.webp", ".webp");
      if (
        role !== "master" &&
        !store
          .view(s, role)
          .locations.some((l) => l.image === base || l.thumbnail === url) &&
        !store.view(s, role).tokens.some((t) => t.image === base)
      )
        throw Error("Изображение недоступно");
      res.setHeader("Cache-Control", "private, max-age=3600");
      res
        .type("webp")
        .send(
          await readFile(
            path.resolve(dir, "images", a.gameId, req.params.file),
          ),
        );
    }),
  );
  app.use(
    express.static("dist", {
      setHeaders(res, file) {
        if (file.endsWith("sw.js")) res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
  app.use((err: any, _req: any, res: any, _next: any) => {
    res.status(err?.message === "Нет доступа" ? 403 : 400).json({
      error:
        err instanceof z.ZodError
          ? "Некорректные данные"
          : err?.code === "LIMIT_FILE_SIZE"
            ? "Изображение больше 40 МБ"
            : (err.message ?? "Ошибка сервера"),
    });
  });
  server.on("upgrade", (req, socket, head) => {
    try {
      const url = new URL(req.url ?? "", "http://localhost");
      const ticket = url.searchParams.get("ticket") ?? "";
      const t = tickets.get(ticket);
      tickets.delete(ticket);
      if (url.pathname !== "/ws" || !t || t.expires < Date.now())
        throw Error("Нет доступа");
      wss.handleUpgrade(req, socket, head, (ws) => {
        clients.set(ws, { ...t, alive: true });
        snapshot(ws);
        publish(t.auth.gameId);
        let count = 0;
        let start = Date.now();
        ws.on("pong", () => {
          const c = clients.get(ws);
          if (c) c.alive = true;
        });
        ws.on("message", (raw) => {
          try {
            if (Date.now() - start > 1000) {
              count = 0;
              start = Date.now();
            }
            if (++count > 40) throw Error("Слишком много действий");
            const msg = JSON.parse(raw.toString());
            const result = execute(store, t.auth, msg);
            if (!result.duplicate) publish(t.auth.gameId, result.patch);
            ws.send(
              JSON.stringify({
                type: "ack",
                opId: msg.opId,
                patch: result.patch,
              }),
            );
          } catch (e) {
            let opId;
            try {
              opId = JSON.parse(raw.toString()).opId;
            } catch {}
            ws.send(
              JSON.stringify({
                type: "error",
                opId,
                error:
                  e instanceof z.ZodError
                    ? "Некорректные данные"
                    : (e as Error).message,
              }),
            );
          }
        });
        ws.on("close", () => {
          clients.delete(ws);
          publish(t.auth.gameId);
        });
        ws.on("error", () => ws.close());
      });
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
    }
  });
  const interval = setInterval(() => {
    for (const [ws, c] of clients) {
      if (!c.alive) {
        ws.terminate();
        continue;
      }
      c.alive = false;
      ws.ping();
    }
    for (const [key, t] of tickets)
      if (t.expires < Date.now()) tickets.delete(key);
    for (const [key, l] of limits) if (l.until < Date.now()) limits.delete(key);
  }, 15000);
  interval.unref();
  server.on("close", () => {
    clearInterval(interval);
    wss.close();
    store.db.close();
  });
  return { app, server, store, wss };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const { server } = createApp();
  server.listen(
    Number(process.env.PORT ?? 3001),
    process.env.HOST ?? "0.0.0.0",
    () => console.log("Карта: http://localhost:" + (process.env.PORT ?? 3001)),
  );
}
