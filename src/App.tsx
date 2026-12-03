import { useCallback, useEffect, useRef, useState } from "react";
import {
  Map,
  Users,
  Pencil,
  MapPin,
  LocateFixed,
  Plus,
  Minus,
  Maximize,
  Monitor,
  Link,
  Upload,
  ChevronUp,
  ChevronDown,
  Check,
  Undo2,
  MousePointer2,
  Trash2,
  Settings,
  Copy,
  LogOut,
  Eye,
  EyeOff,
} from "lucide-react";
import QRCode from "qrcode";
import type {
  Auth,
  Camera,
  Location,
  Token,
  Mark,
  DrawingKind,
} from "../shared/model";
import { api } from "./api";
import { useSync } from "./sync";
import { MapCanvas, Thumbnail, type Tool } from "./map/MapCanvas";
import { initialCamera, type Point } from "./map/camera";
import { Button, Panel, Editor, Field } from "./ui/components";
const palette = [
  "#31a587",
  "#d68c49",
  "#658cdb",
  "#b878c7",
  "#e16b71",
  "#d2b74c",
];
const gameKey = (id: string) => "near:auth:" + id;
function storedAuth() {
  const p = new URLSearchParams(location.hash.slice(1));
  const game = p.get("game");
  try {
    return JSON.parse(
      localStorage.getItem(game ? gameKey(game) : "near:last") ?? "null",
    ) as Auth | null;
  } catch {
    return null;
  }
}
function remember(a: Auth) {
  if (a.role !== "screen") {
    localStorage.setItem(gameKey(a.gameId), JSON.stringify(a));
    localStorage.setItem("near:last", JSON.stringify(a));
  }
}
export default function App() {
  const params = new URLSearchParams(location.hash.slice(1)),
    [auth, setAuth] = useState<Auth | null>(() =>
      params.get("role") === "screen" ? null : storedAuth(),
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [panel, setPanel] = useState("locations"),
    [tool, setTool] = useState<Tool>({ kind: "view" }),
    [viewId, setViewId] = useState<string | null>(null),
    [cameras, setCameras] = useState<Record<string, Camera>>({}),
    [selection, setSelection] = useState<(Token | Mark)[]>([]),
    [editor, setEditor] = useState<{
      kind: "token" | "note" | "location" | "mark";
      obj?: Token | Mark | Location;
      point?: Point;
    } | null>(null),
    [invite, setInvite] = useState<{ invite: string; screen: string } | null>(
      () => {
        try {
          return JSON.parse(
            localStorage.getItem("near:links:" + storedAuth()?.gameId) ??
              "null",
          );
        } catch {
          return null;
        }
      },
    ),
    [preview, setPreview] = useState(false),
    [qr, setQr] = useState(""),
    [color, setColor] = useState(palette[0]),
    [width, setWidth] = useState(4);
  const { state, status, pending, send } = useSync(auth, setError),
    screen = auth?.role === "screen",
    master = auth?.role === "master";
  const stateRef = useRef(state);
  stateRef.current = state;
  const cameraTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestCamera = useRef<{ id: string; camera: Camera }>(undefined);
  const login = (a: Auth) => {
    remember(a);
    setAuth(a);
  };
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 7000);
    return () => clearTimeout(t);
  }, [error]);
  useEffect(() => {
    if (!auth || !state) return;
    const key = "near:cameras:" + auth.gameId;
    try {
      setCameras(JSON.parse(localStorage.getItem(key) ?? "{}"));
    } catch {}
  }, [auth?.gameId, !!state]);
  useEffect(() => {
    if (!auth || !state) return;
    localStorage.setItem(
      "near:cameras:" + auth.gameId,
      JSON.stringify(cameras),
    );
  }, [cameras, auth?.gameId, !!state]);
  useEffect(() => {
    if (
      state &&
      !screen &&
      (!viewId || !state.locations.some((l) => l.id === viewId))
    ) {
      setViewId(
        [...state.locations].sort((a, b) => a.order - b.order)[0]?.id ?? null,
      );
    }
  }, [state?.locations, viewId, screen]);
  const currentId = screen ? state?.broadcast.locationId : viewId;
  const loc = state?.locations.find((l) => l.id === currentId);
  const camera = screen
    ? state?.broadcast.camera
    : loc
      ? (cameras[loc.id] ?? initialCamera(loc))
      : undefined;
  const broadcast = useCallback(
    (id: string, c: Camera) => {
      if (!master || status !== "online") return;
      latestCamera.current = { id, camera: c };
      if (cameraTimer.current) return;
      cameraTimer.current = setTimeout(() => {
        cameraTimer.current = undefined;
        const latest = latestCamera.current;
        if (latest)
          void send({
            type: "camera",
            locationId: latest.id,
            camera: latest.camera,
          });
      }, 120);
    },
    [master, status],
  );
  const onCamera = useCallback(
    (c: Camera) => {
      if (!loc || screen) return;
      setCameras((v) => ({ ...v, [loc.id]: c }));
      broadcast(loc.id, c);
    },
    [loc?.id, broadcast, screen],
  );
  useEffect(() => {
    if (loc && camera && master && status === "online")
      broadcast(loc.id, camera);
  }, [loc?.id, camera?.x, camera?.y, camera?.zoom, status, master]);
  useEffect(() => () => clearTimeout(cameraTimer.current), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTool({ kind: "view" });
        setSelection([]);
        setEditor(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (params.get("role") !== "screen" || auth) return;
    setBusy(true);
    api("join", {
      gameId: params.get("game"),
      key: params.get("key"),
      role: "screen",
    })
      .then((r) => login(r.auth))
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);
  const own = state?.tokens.find((t) => t.owner === auth?.participantId);
  const openLocation = (id: string) => {
    setViewId(id);
    setSelection([]);
    setTool({ kind: "view" });
    setPanel("");
  };
  const find = (t: Token) => {
    if (!t.locationId) {
      setError("Токен ещё не размещён на карте");
      return;
    }
    const l = state?.locations.find((l) => l.id === t.locationId);
    if (!l) {
      setError("Локация пока не опубликована");
      return;
    }
    openLocation(l.id);
    setCameras((cs) => ({
      ...cs,
      [l.id]: { x: t.x, y: t.y, zoom: Math.max(cs[l.id]?.zoom ?? 1, 2) },
    }));
  };
  const run = async (fn: () => Promise<any>) => {
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const links = (kind: "player" | "screen") => {
    if (!auth || !invite) return "";
    return (
      location.origin +
      "/#" +
      new URLSearchParams({
        game: auth.gameId,
        role: kind,
        key: kind === "player" ? invite.invite : invite.screen,
      })
    );
  };
  useEffect(() => {
    if (!invite || !auth) return;
    const url = links(panel === "screen" ? "screen" : "player");
    QRCode.toDataURL(url, {
      width: 200,
      margin: 1,
      color: { dark: "#172422", light: "#ffffff" },
    })
      .then(setQr)
      .catch(() => setError("Не удалось создать QR-код"));
  }, [invite, panel, auth?.gameId]);
  const ensureLinks = () =>
    run(async () => {
      if (invite) return;
      const r = await api("invitations", {}, auth!);
      setInvite(r);
      localStorage.setItem("near:links:" + auth!.gameId, JSON.stringify(r));
    });
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      setError("Ссылка скопирована");
    } catch {
      setError("Не удалось скопировать. Выделите ссылку вручную");
    }
  };
  const uploadLocation = (file: File) =>
    run(async () => {
      const f = new FormData();
      f.append("image", file);
      f.append("name", file.name.replace(/\.[^.]+$/, ""));
      const l = await api("upload", f, auth!);
      setViewId(l.id);
      setEditor({ kind: "location", obj: l });
    });
  const tap = async (p: Point) => {
    if (tool.kind === "move" && loc) {
      const t = state!.tokens.find((t) => t.id === tool.token.id);
      if (
        t &&
        (await send({
          type: "token.move",
          id: t.id,
          version: t.version,
          locationId: loc.id,
          ...p,
        }))
      )
        setTool({ kind: "view" });
    } else if (tool.kind === "markMove") {
      const m = state!.marks.find((x) => x.id === tool.mark.id);
      if (m) {
        const dx = p.x - m.points[0],
          dy = p.y - m.points[1];
        if (
          await send({
            ...m,
            type: "mark.update",
            points: m.points.map((n, i) => n + (i % 2 ? dy : dx)),
          })
        )
          setTool({ kind: "view" });
      }
    } else if (tool.kind === "note") setEditor({ kind: "note", point: p });
  };
  const saveEditor = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      if (!editor) return;
      let ok = false;
      const obj = editor.obj;
      if (editor.kind === "token") {
        const file = f.get("image") as File;
        let image = (obj as Token)?.image;
        if (file?.size) {
          const data = new FormData();
          data.append("image", file);
          image = (await api("upload?kind=token", data, auth!)).image;
        }
        if (f.get("removeImage")) image = undefined;
        ok = await send({
          type: obj ? "token.update" : "token.create",
          ...(obj ? { id: obj.id, version: obj.version } : {}),
          name: f.get("name"),
          color: f.get("color"),
          size: Number(f.get("size")),
          image,
        });
      } else if (editor.kind === "location" && obj) {
        ok = await send({
          ...obj,
          type: "location.update",
          name: f.get("name"),
          published: f.get("published") === "on",
        });
      } else if (editor.kind === "note") {
        const m = obj as Mark | undefined;
        ok = await send({
          type: m ? "mark.update" : "mark.create",
          ...(m ? { id: m.id, version: m.version } : {}),
          locationId: loc!.id,
          kind: "note",
          points: m?.points ?? [editor.point!.x, editor.point!.y],
          color: f.get("color"),
          width: 3,
          text: f.get("text"),
          icon: f.get("icon"),
        });
      } else if (editor.kind === "mark" && obj) {
        ok = await send({
          ...obj,
          type: "mark.update",
          color: f.get("color"),
          width: Number(f.get("width")),
        });
      }
      if (ok) {
        setEditor(null);
        setSelection([]);
        setTool({ kind: "view" });
      }
    });
  };
  const remove = (
    obj: Token | Mark | Location,
    collection: "tokens" | "marks" | "locations",
  ) =>
    run(async () => {
      if (
        !window.confirm(
          collection === "locations"
            ? "Удалить локацию и её пометки? Токены останутся в списке."
            : "Удалить объект?",
        )
      )
        return;
      if (
        await send({
          type: "delete",
          collection,
          id: obj.id,
          version: obj.version,
        })
      ) {
        setSelection([]);
        setEditor(null);
      }
    });
  if (!auth)
    return (
      <main className="welcome">
        <div className="brand">
          <Map size={23} />
          <b>рядом</b>
          <span>КАРТА ВАШЕЙ ИГРЫ</span>
        </div>
        <section className="welcome-card">
          <div className="welcome-symbol">
            <Map size={38} />
          </div>
          <h1>
            {params.get("game")
              ? "Присоединиться к игре"
              : "Вся компания. На одной карте."}
          </h1>
          <p>
            {params.get("game")
              ? "Выберите имя, чтобы мастер узнал вас. Затем возьмите свободный токен."
              : "Загрузите локацию, пригласите друзей и отмечайте, кто где находится."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get("name");
              void run(async () => {
                if (params.get("game")) {
                  const r = await api("join", {
                    gameId: params.get("game"),
                    key: params.get("key"),
                    role: "player",
                    name,
                  });
                  login(r.auth);
                } else {
                  const r = await api("games", { name });
                  setInvite({ invite: r.invite, screen: r.screen });
                  localStorage.setItem(
                    "near:links:" + r.auth.gameId,
                    JSON.stringify({ invite: r.invite, screen: r.screen }),
                  );
                  login(r.auth);
                }
              });
            }}
          >
            <Field label={params.get("game") ? "Ваше имя" : "Название игры"}>
              <input
                name="name"
                maxLength={params.get("game") ? 40 : 80}
                required
                placeholder={
                  params.get("game")
                    ? "Как к вам обращаться"
                    : "Например, четверговая игра"
                }
                autoFocus
              />
            </Field>
            <Button className="primary wide" disabled={busy}>
              {busy
                ? "Подключаемся…"
                : params.get("game")
                  ? "Войти в игру"
                  : "Создать игру"}
            </Button>
          </form>
          <small>Без регистрации · Без подписок</small>
        </section>
        {error && (
          <div className="toast" role="alert">
            {error}
          </div>
        )}
      </main>
    );
  const locations = [...(state?.locations ?? [])].sort(
    (a, b) => a.order - b.order,
  );
  const selected =
    selection.length === 1
      ? (state?.tokens.find((t) => t.id === selection[0].id) ??
        state?.marks.find((m) => m.id === selection[0].id) ??
        null)
      : null;
  const isToken = (obj: Token | Mark): obj is Token => "size" in obj;
  const canEdit = selected && (master || selected.owner === auth.participantId);
  return (
    <main className={"workspace " + (screen ? "screen-mode" : "")}>
      {loc && state ? (
        <MapCanvas
          key={loc.id}
          auth={auth}
          location={loc}
          tokens={state.tokens.filter((t) => t.locationId === loc.id)}
          marks={state.marks.filter((m) => m.locationId === loc.id)}
          camera={camera}
          onCamera={onCamera}
          tool={screen ? { kind: "view" } : tool}
          readonly={screen}
          onTap={tap}
          onDraw={async (m) => {
            await send({ type: "mark.create", ...m });
          }}
          onSelect={(objs) => {
            setSelection(objs);
            if (objs.length) setPanel("");
          }}
          onError={setError}
        />
      ) : (
        <div className="empty-map">
          <Map size={44} />
          <h1>
            {status !== "online"
              ? "Подключаемся к игре…"
              : screen
                ? "Ожидаем карту мастера"
                : master
                  ? "Начните с картинки"
                  : "Мастер готовит локацию"}
          </h1>
          <p>
            {status === "online" &&
              (screen
                ? "Карта появится здесь автоматически."
                : master
                  ? "Любое изображение станет местом вашей игры."
                  : "Опубликованные карты появятся здесь автоматически.")}
          </p>
          {master && status === "online" && (
            <label className="button primary upload-button">
              <Upload size={19} />
              Загрузить карту
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(e) =>
                  e.target.files?.[0] && uploadLocation(e.target.files[0])
                }
              />
            </label>
          )}
        </div>
      )}
      {!screen && (
        <>
          <header className="topbar">
            <div className="brand">
              <Map size={22} />
              <b>рядом</b>
            </div>
            <div className="location-title">
              <strong>{loc?.name ?? state?.name ?? "Карта игры"}</strong>
              <span>
                {master ? "Мастер" : "Игрок"}
                {loc && !loc.published ? " · Черновик" : ""}
              </span>
            </div>
            <div className="top-actions">
              {master && (
                <>
                  <Button
                    icon={Link}
                    aria-label="Пригласить игроков"
                    onClick={() => {
                      setPanel(panel === "invite" ? "" : "invite");
                      void ensureLinks();
                    }}
                  />
                  <Button
                    icon={Monitor}
                    aria-label="Общий экран"
                    onClick={() => {
                      setPanel(panel === "screen" ? "" : "screen");
                      void ensureLinks();
                    }}
                  />
                </>
              )}
              <span className={"connection " + status} role="status">
                {status === "online"
                  ? pending
                    ? "Сохраняем…"
                    : "На связи"
                  : status === "connecting"
                    ? "Подключение…"
                    : "Нет связи"}
              </span>
              <Button
                icon={LogOut}
                aria-label="Выйти из игры"
                onClick={() => {
                  if (
                    window.confirm(
                      "Выйти? Доступ к игре сохранится на этом устройстве.",
                    )
                  ) {
                    setAuth(null);
                    location.hash = "";
                  }
                }}
              />
            </div>
          </header>
          <nav className="toolbar" aria-label="Инструменты карты">
            {[
              { id: "locations", icon: Map, label: "Локации" },
              { id: "tokens", icon: Users, label: "Токены" },
              { id: "draw", icon: Pencil, label: "Рисовать" },
            ].map((i) => (
              <Button
                key={i.id}
                active={panel === i.id}
                icon={i.icon}
                onClick={() => {
                  setPanel(panel === i.id ? "" : i.id);
                  setSelection([]);
                  if (i.id !== "draw") setTool({ kind: "view" });
                }}
              >
                {i.label}
              </Button>
            ))}
            <Button
              icon={MapPin}
              active={tool.kind === "note"}
              disabled={!loc || status !== "online"}
              onClick={() => {
                setTool({ kind: "note" });
                setPanel("");
                setSelection([]);
              }}
            >
              Пометка
            </Button>
            <div className="toolbar-divider" />
            <Button
              icon={LocateFixed}
              disabled={!own}
              onClick={() => own && find(own)}
            >
              Найти себя
            </Button>
          </nav>
          {loc && (
            <div className="map-controls">
              <Button
                icon={Plus}
                aria-label="Приблизить"
                onClick={() =>
                  onCamera({
                    ...camera!,
                    zoom: Math.min(100, camera!.zoom * 1.35),
                  })
                }
              />
              <Button
                icon={Minus}
                aria-label="Отдалить"
                onClick={() =>
                  onCamera({
                    ...camera!,
                    zoom: Math.max(0.05, camera!.zoom / 1.35),
                  })
                }
              />
              <Button
                icon={Maximize}
                aria-label="Показать всю карту"
                onClick={() => onCamera(initialCamera(loc))}
              />
            </div>
          )}
          {tool.kind !== "view" && (
            <div className="action-hint">
              <span>
                {tool.kind === "move"
                  ? "Нажмите, куда поставить «" + tool.token.name + "»"
                  : tool.kind === "markMove"
                    ? "Выберите новое положение"
                    : tool.kind === "note"
                      ? "Нажмите, где поставить пометку"
                      : "Один палец рисует · Два двигают карту"}
              </span>
              <Button onClick={() => setTool({ kind: "view" })}>Отмена</Button>
            </div>
          )}
          {panel === "locations" && (
            <Panel title="Локации" onClose={() => setPanel("")}>
              <div className="panel-list">
                {locations.length === 0 && (
                  <p className="muted">
                    {master
                      ? "Загрузите первую карту."
                      : "Пока нет опубликованных локаций."}
                  </p>
                )}
                {locations.map((l, i) => (
                  <div
                    className={
                      "location-card " + (l.id === loc?.id ? "selected" : "")
                    }
                    key={l.id}
                  >
                    <button
                      className="location-open"
                      onClick={() => openLocation(l.id)}
                    >
                      <Thumbnail auth={auth} url={l.thumbnail} />
                      <span>
                        <strong>{l.name}</strong>
                        <small>
                          {!l.published ? "Черновик · " : ""}
                          {state?.tokens
                            .filter((t) => t.locationId === l.id)
                            .map((t) => t.name)
                            .join(", ") || "Пока никого"}
                        </small>
                      </span>
                      {l.id === loc?.id && <Check size={18} />}
                    </button>
                    {master && (
                      <div className="location-actions">
                        <Button
                          icon={l.published ? Eye : EyeOff}
                          aria-label={l.published ? "Скрыть" : "Опубликовать"}
                          onClick={() =>
                            send({
                              ...l,
                              type: "location.update",
                              published: !l.published,
                            })
                          }
                        />
                        <Button
                          icon={Settings}
                          aria-label={"Изменить " + l.name}
                          onClick={() =>
                            setEditor({ kind: "location", obj: l })
                          }
                        />
                        <Button
                          icon={ChevronUp}
                          disabled={i === 0}
                          aria-label="Выше"
                          onClick={async () => {
                            const other = locations[i - 1];
                            if (
                              await send({
                                ...l,
                                type: "location.update",
                                order: other.order,
                              })
                            )
                              await send({
                                ...other,
                                type: "location.update",
                                order: l.order,
                              });
                          }}
                        />
                        <Button
                          icon={ChevronDown}
                          disabled={i === locations.length - 1}
                          aria-label="Ниже"
                          onClick={async () => {
                            const other = locations[i + 1];
                            if (
                              await send({
                                ...l,
                                type: "location.update",
                                order: other.order,
                              })
                            )
                              await send({
                                ...other,
                                type: "location.update",
                                order: l.order,
                              });
                          }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {master && (
                <label className="button primary wide upload-button">
                  <Upload size={18} />
                  {busy ? "Загружаем…" : "Загрузить карту"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={busy || status !== "online"}
                    onChange={(e) => {
                      if (e.target.files?.[0])
                        void uploadLocation(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              <p className="panel-footnote">
                Просмотр другой карты не перемещает ваш токен.
              </p>
            </Panel>
          )}
          {panel === "tokens" && (
            <Panel title="Токены" onClose={() => setPanel("")}>
              <div className="panel-list">
                {!state?.tokens.length && (
                  <p className="muted">
                    {master
                      ? "Создайте фишки игроков и других объектов."
                      : "Мастер скоро добавит токены."}
                  </p>
                )}
                {state?.tokens.map((t) => (
                  <button
                    key={t.id}
                    className="token-row"
                    onClick={() => {
                      setSelection([t]);
                      setPanel("");
                    }}
                  >
                    <span className="avatar" style={{ background: t.color }}>
                      {t.name.charAt(0)}
                    </span>
                    <span>
                      <strong>
                        {t.name}
                        {t.owner === auth.participantId ? " · Вы" : ""}
                      </strong>
                      <small>
                        {locations.find((l) => l.id === t.locationId)?.name ??
                          "Не на карте"}
                        {!t.owner ? " · Свободен" : ""}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
              {master && (
                <Button
                  className="primary wide"
                  icon={Plus}
                  onClick={() => setEditor({ kind: "token" })}
                >
                  Создать токен
                </Button>
              )}
              <div className="participants">
                <h3>Участники</h3>
                {state?.participants
                  .filter((p) => p.role !== "screen")
                  .map((p) => (
                    <div key={p.id}>
                      <span>{p.name}</span>
                      <small>{p.online ? "На связи" : "Не в сети"}</small>
                    </div>
                  ))}
              </div>
            </Panel>
          )}
          {panel === "draw" && (
            <Panel title="Рисование" onClose={() => setPanel("")}>
              <div className="tool-grid">
                {(
                  [
                    { kind: "free", label: "Карандаш" },
                    { kind: "arrow", label: "Стрелка" },
                    { kind: "line", label: "Линия" },
                    { kind: "circle", label: "Круг" },
                    { kind: "rect", label: "Прямоугольник" },
                  ] as { kind: DrawingKind; label: string }[]
                ).map((t) => (
                  <Button
                    key={t.kind}
                    active={tool.kind === t.kind}
                    disabled={!loc || status !== "online"}
                    onClick={() => setTool({ kind: t.kind, color, width })}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
              <Field label="Цвет">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => {
                    setColor(e.target.value);
                    if ("color" in tool)
                      setTool({ ...tool, color: e.target.value });
                  }}
                />
              </Field>
              <Field label={"Толщина · " + width}>
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={width}
                  onChange={(e) => {
                    const width = +e.target.value;
                    setWidth(width);
                    if ("width" in tool) setTool({ ...tool, width });
                  }}
                />
              </Field>
              <Button
                className="wide"
                icon={Undo2}
                disabled={status !== "online"}
                onClick={() => send({ type: "undo" })}
              >
                Отменить последнее
              </Button>
              <Button
                className="wide"
                icon={MousePointer2}
                onClick={() => setTool({ kind: "view" })}
              >
                Вернуться к просмотру
              </Button>
            </Panel>
          )}
          {(panel === "invite" || panel === "screen") && master && (
            <Panel
              title={panel === "screen" ? "Общий экран" : "Пригласить игроков"}
              onClose={() => setPanel("")}
            >
              <p className="muted">
                {panel === "screen"
                  ? "Откройте ссылку на телевизоре или проекторе. Экран повторяет вашу карту и её масштаб."
                  : "Отправьте ссылку или покажите QR-код. Регистрация не нужна."}
              </p>
              {invite ? (
                <>
                  <img className="qr" src={qr} alt="QR-код подключения" />
                  <input
                    aria-label="Ссылка подключения"
                    className="link-input"
                    readOnly
                    value={links(panel === "screen" ? "screen" : "player")}
                  />
                  <Button
                    className="primary wide"
                    icon={Copy}
                    onClick={() =>
                      copy(links(panel === "screen" ? "screen" : "player"))
                    }
                  >
                    Скопировать ссылку
                  </Button>
                  {panel === "screen" && (
                    <>
                      <a
                        className="button wide"
                        href={links("screen")}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Открыть общий экран
                      </a>
                      <Button
                        className="wide"
                        icon={Monitor}
                        onClick={() => setPreview(!preview)}
                      >
                        {preview ? "Закрыть превью" : "Показать превью"}
                      </Button>
                      {preview && (
                        <iframe
                          className="screen-preview"
                          title="Превью общего экрана"
                          src={links("screen")}
                        />
                      )}
                    </>
                  )}
                </>
              ) : (
                <p>Готовим ссылку…</p>
              )}
              <p className="panel-footnote">
                Сохраните адрес мастера на этом устройстве. Не передавайте
                данные его доступа.
              </p>
            </Panel>
          )}
          {selection.length > 0 && (
            <Panel
              title={
                selected
                  ? isToken(selected)
                    ? selected.name
                    : selected.kind === "note"
                      ? (selected.text ?? "Пометка")
                      : "Рисунок"
                  : "Выберите объект"
              }
              onClose={() => setSelection([])}
            >
              {selection.length > 1
                ? selection.map((o) => (
                    <Button
                      key={o.id}
                      className="wide"
                      onClick={() => setSelection([o])}
                    >
                      {isToken(o) ? o.name : (o.text ?? "Рисунок")}
                    </Button>
                  ))
                : selected && (
                    <div className="context-actions">
                      {isToken(selected) ? (
                        <>
                          <Button
                            icon={LocateFixed}
                            onClick={() => {
                              find(selected);
                              setSelection([]);
                            }}
                          >
                            Показать на карте
                          </Button>
                          {!master && !own && !selected.owner && (
                            <Button
                              className="primary"
                              disabled={status !== "online"}
                              onClick={async () => {
                                if (
                                  await send({
                                    type: "token.claim",
                                    id: selected.id,
                                  })
                                )
                                  setSelection([]);
                              }}
                            >
                              Выбрать этот токен
                            </Button>
                          )}
                          {canEdit && (
                            <>
                              <Button
                                className="primary"
                                disabled={!loc || status !== "online"}
                                icon={MapPin}
                                onClick={() => {
                                  setTool({ kind: "move", token: selected });
                                  setSelection([]);
                                }}
                              >
                                {selected.locationId === loc?.id
                                  ? "Переместить"
                                  : "Разместить на этой карте"}
                              </Button>
                              <Button
                                icon={Settings}
                                onClick={() =>
                                  setEditor({ kind: "token", obj: selected })
                                }
                              >
                                Изменить оформление
                              </Button>
                            </>
                          )}
                          {master && (
                            <Field label="Назначить игроку / восстановить доступ">
                              <select
                                value={selected.owner ?? ""}
                                onChange={(e) => {
                                  void send({
                                    type: "token.assign",
                                    id: selected.id,
                                    owner: e.target.value || null,
                                  });
                                  setSelection([]);
                                }}
                              >
                                <option value="">Свободный токен</option>
                                {state?.participants
                                  .filter((p) => p.role === "player")
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                              </select>
                            </Field>
                          )}
                        </>
                      ) : canEdit ? (
                        <>
                          <Button
                            icon={Settings}
                            onClick={() =>
                              setEditor({
                                kind:
                                  selected.kind === "note" ? "note" : "mark",
                                obj: selected,
                              })
                            }
                          >
                            Изменить
                          </Button>
                          <Button
                            icon={MapPin}
                            onClick={() => {
                              setTool({ kind: "markMove", mark: selected });
                              setSelection([]);
                            }}
                          >
                            Переместить
                          </Button>
                        </>
                      ) : (
                        <p className="muted">Пометка другого участника</p>
                      )}
                      {(master || (!isToken(selected) && canEdit)) && (
                        <Button
                          danger
                          icon={Trash2}
                          onClick={() =>
                            remove(
                              selected,
                              isToken(selected) ? "tokens" : "marks",
                            )
                          }
                        >
                          Удалить
                        </Button>
                      )}
                    </div>
                  )}
            </Panel>
          )}
          {editor && (
            <Editor
              title={
                editor.kind === "token"
                  ? editor.obj
                    ? "Оформление токена"
                    : "Новый токен"
                  : editor.kind === "location"
                    ? "Настройки локации"
                    : editor.kind === "note"
                      ? "Пометка"
                      : "Оформление рисунка"
              }
              onClose={() => setEditor(null)}
              onSubmit={saveEditor}
              busy={busy}
            >
              {editor.kind === "token" && (
                <>
                  <Field label="Название">
                    <input
                      name="name"
                      required
                      maxLength={80}
                      defaultValue={(editor.obj as Token)?.name ?? ""}
                      autoFocus
                    />
                  </Field>
                  <Field label="Цвет">
                    <input
                      type="color"
                      name="color"
                      defaultValue={
                        (editor.obj as Token)?.color ??
                        palette[(state?.tokens.length ?? 0) % palette.length]
                      }
                    />
                  </Field>
                  <Field label="Размер на карте">
                    <input
                      name="size"
                      type="number"
                      min="12"
                      max="400"
                      required
                      defaultValue={
                        (editor.obj as Token)?.size ??
                        Math.round(Math.max(32, (loc?.width ?? 1600) / 30))
                      }
                    />
                  </Field>
                  <Field label="Изображение · необязательно">
                    <input name="image" type="file" accept="image/*" />
                  </Field>
                  {(editor.obj as Token)?.image && (
                    <label className="checkbox">
                      <input name="removeImage" type="checkbox" />
                      Убрать изображение
                    </label>
                  )}
                </>
              )}
              {editor.kind === "location" && (
                <>
                  <Field label="Название">
                    <input
                      name="name"
                      required
                      maxLength={80}
                      defaultValue={(editor.obj as Location)?.name}
                    />
                  </Field>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      name="published"
                      defaultChecked={(editor.obj as Location)?.published}
                    />
                    Доступна игрокам
                  </label>
                  <p className="muted">
                    Пока локация скрыта, её видит только мастер.
                  </p>
                  <Button
                    type="button"
                    danger
                    icon={Trash2}
                    onClick={() => remove(editor.obj as Location, "locations")}
                  >
                    Удалить локацию
                  </Button>
                </>
              )}
              {editor.kind === "note" && (
                <>
                  <Field label="Подпись">
                    <input
                      name="text"
                      maxLength={120}
                      required
                      autoFocus
                      defaultValue={(editor.obj as Mark)?.text}
                    />
                  </Field>
                  <Field label="Значок · необязательно">
                    <input
                      name="icon"
                      maxLength={8}
                      placeholder="Например, ! или ★"
                      defaultValue={(editor.obj as Mark)?.icon}
                    />
                  </Field>
                  <Field label="Цвет">
                    <input
                      type="color"
                      name="color"
                      defaultValue={(editor.obj as Mark)?.color ?? color}
                    />
                  </Field>
                </>
              )}
              {editor.kind === "mark" && (
                <>
                  <Field label="Цвет">
                    <input
                      name="color"
                      type="color"
                      defaultValue={(editor.obj as Mark).color}
                    />
                  </Field>
                  <Field label="Толщина">
                    <input
                      name="width"
                      type="number"
                      min="1"
                      max="30"
                      required
                      defaultValue={(editor.obj as Mark).width}
                    />
                  </Field>
                </>
              )}
            </Editor>
          )}
        </>
      )}
      {screen && status !== "online" && (
        <span className={"screen-connection connection " + status}>
          Соединение потеряно · Переподключаемся…
        </span>
      )}
      {error && (
        <div className="toast" role="alert" onClick={() => setError("")}>
          {error}
        </div>
      )}
      {!screen && status === "offline" && (
        <div className="offline-banner" role="status">
          Нет соединения. Изменения недоступны. Подключаемся автоматически…
        </div>
      )}
    </main>
  );
}
