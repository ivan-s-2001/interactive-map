import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  Map as MapIcon,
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
  Redo2,
  Eraser,
  MousePointer2,
  Trash2,
  Settings,
  Copy,
  LogOut,

  Ellipsis,
  ArrowRight,
  Circle,
  Square,
  MoveUpRight,
  Slash,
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
import { constrainCamera, fit, initialCamera, initialDeviceCamera, type Point } from "./map/camera";
import { groupPlacement, tokenRadius, tokenSizeSlider, diameterFromSlider } from "./map/tokenSize";
import { defaultTokenDiameter } from "../shared/model";
import { Button, Panel, Editor, Field } from "./ui/components";
import { TokenLibrary } from "./ui/TokenLibrary";
import type { TokenAnchor } from "./ui/tokenContextLayout";
import { MapIllustration } from "./ui/MapIllustration";
import {ObjectContext} from "./ui/ObjectContext";
import {isToken} from "./ui/objectActions";
import {TokenAppearanceFields} from "./ui/TokenAppearanceFields";
import {LocationLibrary, orderedLocations} from "./ui/LocationLibrary";
import { workspaceReducer, initialWorkspace, backTarget, type EditorState } from "./ui/workspaceState";
import {initialAuth,rememberGame} from "./ui/savedGames";
import {GameHome} from "./ui/GameHome";
import {ScreenPreview,ScreenControls} from "./ui/ScreenDisplay";
import {useBroadcastCamera} from "./map/useBroadcastCamera";

const palette = [
  "#31a587",
  "#d68c49",
  "#658cdb",
  "#b878c7",
  "#e16b71",
  "#d2b74c",
];
export default function App() {
  const [route,setRoute]=useState(location.hash);
  const params = new URLSearchParams(route.slice(1));
  const [auth, setAuth] = useState<Auth | null>(()=>initialAuth(route)),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [viewId, setViewId] = useState<string | null>(null),
    [cameras, setCameras] = useState<Record<string, Camera>>({}),
    [cameraGame,setCameraGame]=useState<string|null>(null),
    [transferToken, setTransferToken] = useState<Token | null>(null),
    [groupTarget, setGroupTarget] = useState<Location | null>(null),
    [groupSelected, setGroupSelected] = useState<string[]>([]),
    [invite,setInvite]=useState<{invite:string;screen:string}|null>(null),
    [preview, setPreview] = useState(false),
    [recoveryLink,setRecoveryLink]=useState<{url:string;name:string;expires:number}|null>(null),
    [masterBackup,setMasterBackup]=useState<string|null>(null),
    [uiSize, setUiSize] = useState(() => {
      const saved = localStorage.getItem("near:ui-size");
      return saved === "compact" || saved === "large" ? saved : "auto";
    }),
    [previewTokenSize, setPreviewTokenSize] = useState(80),
    [qr, setQr] = useState(""),
    [color, setColor] = useState(palette[0]),
    [width, setWidth] = useState(4);
  const [workspace, dispatch] = useReducer(workspaceReducer, initialWorkspace);
  const {panel,tool,selection,selectionAnchor,tokenAnchor,editor}=workspace;
  const setPanel=useCallback((value:string)=>dispatch({type:"panel",value}),[]);
  const setTool=useCallback((value:Tool)=>dispatch({type:"tool",value}),[]);
  const setSelection=useCallback((value:(Token|Mark)[])=>dispatch({type:"selection",value}),[]);
  const setSelectionAnchor=useCallback((value:Point|null)=>dispatch({type:"selectionAnchor",value}),[]);
  const setTokenAnchor=useCallback((value:TokenAnchor|null)=>dispatch({type:"tokenAnchor",value}),[]);
  const setEditor=useCallback((value:EditorState|null)=>dispatch({type:"editor",value}),[]);
  const { state, status, pending, send, sendLive, realtime, liveEvents } = useSync(auth, setError),
    screen = auth?.role === "screen",
    master = auth?.role === "master";
  const own = auth?.role === "player" ? state?.tokens.find(t => t.owner === auth.participantId) : undefined;

  const stateRef = useRef(state);
  stateRef.current = state;
  const transferFrom = useRef<string | null>(null);
  const cancelPlacement = () => {
    if (transferFrom.current) setViewId(transferFrom.current);
    transferFrom.current = null;
    setTool({ kind: "view" });
  };
  useEffect(()=>{
    if(status!=="online"){cancelPlacement();dispatch({type:"offline"});}
  },[status]);
  useEffect(()=>{dispatch({type:"reset"});transferFrom.current=null;},[auth?.gameId,auth?.participantId]);
  const cameraTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestCamera = useRef<{ id: string; camera: Camera }>(undefined);
  const login=(a:Auth,name?:string)=>{
    rememberGame(a,name);
    if(a.role!=="screen"){
      const hash="#"+new URLSearchParams({game:a.gameId});
      history.replaceState(null,"",location.pathname+location.search+hash);setRoute(hash);
    }
    setAuth(a);
  };
  const navigate=(hash:string)=>{
    history.pushState(null,"",location.pathname+location.search+hash);
    setRoute(hash);setAuth(initialAuth(hash));setError("");
  };
  useEffect(()=>{
    const routeChange=()=>{setRoute(location.hash);setAuth(initialAuth(location.hash));setError("");};
    window.addEventListener("popstate",routeChange);window.addEventListener("hashchange",routeChange);
    return()=>{window.removeEventListener("popstate",routeChange);window.removeEventListener("hashchange",routeChange);};
  },[]);
  useEffect(()=>{
    setPreview(false);setQr("");setInvite(null);setRecoveryLink(null);setMasterBackup(null);
    if(auth?.role==="master"){try{setInvite(JSON.parse(localStorage.getItem("near:links:"+auth.gameId)??"null"));}catch{}}
    setViewId(null);knownGeometry.current.clear();
    clearTimeout(cameraTimer.current);cameraTimer.current=undefined;latestCamera.current=undefined;
  },[auth?.gameId,auth?.participantId,auth?.secret]);
  useEffect(()=>{if(auth&&state?.id===auth.gameId)rememberGame(auth,state.name);},[auth?.gameId,auth?.participantId,auth?.secret,state?.name,state?.id]);
  useEffect(()=>{
    if(auth&&auth.role!=="screen"&&params.get("key")&&params.get("role")!=="recovery"){
      const hash="#"+new URLSearchParams({game:auth.gameId});
      history.replaceState(null,"",location.pathname+location.search+hash);setRoute(hash);
    }
  },[auth?.gameId,auth?.role,route]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 7000);
    return () => clearTimeout(t);
  }, [error]);
  useEffect(()=>{
    const key=auth?.gameId??null;
    let saved:Record<string,Camera>={};
    if(key)try{saved=JSON.parse(localStorage.getItem("near:cameras:"+key)??"{}")??{};}catch{}
    setCameras(saved);setCameraGame(key);
  },[auth?.gameId]);
  useEffect(()=>{
    if(auth&&cameraGame===auth.gameId)localStorage.setItem("near:cameras:"+auth.gameId,JSON.stringify(cameras));
  },[cameras,cameraGame,auth?.gameId]);
  useEffect(() => {
    if (
      state &&
      master &&
      (!viewId || !state.locations.some((l) => l.id === viewId))
    ) {
      setViewId(
        [...state.locations].sort((a, b) => a.order - b.order)[0]?.id ?? null,
      );
    }
  }, [state?.locations, viewId, master]);
  const currentId = screen ? state?.broadcast.locationId : master ? viewId : own?.locationId;
  const loc = state?.locations.find((l) => l.id === currentId);
  const knownGeometry=useRef(new Map<string,Location>());
  useEffect(()=>{
    if(!state)return;
    const previous=knownGeometry.current;
    const next=new Map(state.locations.map(l=>[l.id,l]));
    const changed=state.locations.filter(l=>previous.has(l.id)&&previous.get(l.id)!.image!==l.image);
    knownGeometry.current=new Map([...previous,...next]);
    if(!changed.length)return;
    setCameras(cs=>{
      const result={...cs};
      for(const l of changed){const old=previous.get(l.id)!,c=cs[l.id];if(c)result[l.id]={...c,x:c.x*l.width/old.width,y:c.y*l.height/old.height};}
      return result;
    });
    if(changed.some(l=>l.id===currentId)){setTool({kind:"view"});setSelection([]);}
  },[state?.locations,currentId]);
  useEffect(() => {
    if (auth?.role !== "player") return;
    dispatch({type:"reset"});
    if (own?.locationId && loc) {
      const id = own.locationId;
      setCameras(cs => ({ ...cs, [id]: cs[id] ?? { ...initialDeviceCamera(loc, { width: innerWidth, height: innerHeight }), x: own.x, y: own.y } }));
    }
  }, [auth?.participantId, own?.id, own?.locationId]);
  useEffect(()=>{
    if(state&&auth)dispatch({type:"prune",state,actor:auth.participantId,master,locationId:currentId});
  },[state,auth?.participantId,master,currentId]);
  const screenCamera=useBroadcastCamera(screen&&loc?state?.broadcast.camera:undefined,screen&&loc?loc.id+":"+loc.image:undefined);
  const camera = screen
    ? screenCamera
    : loc
      ? (cameras[loc.id] ?? initialDeviceCamera(loc, { width: innerWidth, height: innerHeight }))
      : undefined;
  useEffect(() => {
    if (editor?.kind === "location") {
      const l = editor.obj as Location;
      setPreviewTokenSize(
        l.tokenSize ?? defaultTokenDiameter(l),
      );
    }
  }, [editor]);
  const sizing = editor?.kind === "location" && editor.obj?.id === loc?.id;
  const displayedLocation =
    loc && sizing ? { ...loc, tokenSize: previewTokenSize } : loc;
  const sizePreviewTokens: Token[] =
    sizing && loc && camera
      ? ([1, 1.5, 2] as const).map((multiplier, i) => ({
          id: "preview-" + i,
          name: ["Стандартный", "Крупный", "Большой"][i],
          color: "#0066d6",
          size: previewTokenSize,
          sizeMultiplier: multiplier,
          owner: null,
          locationId: loc.id,
          x: camera.x + (i - 1) * previewTokenSize * 2.8,
          y: camera.y - previewTokenSize * 2,
          version: 1,
        }))
      : [];
  const broadcast = useCallback(
    (id: string, c: Camera) => {
      if (
        !master ||
        status !== "online" ||
        stateRef.current?.broadcast.locationId !== id
      )
        return;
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
      setSelection([]);
      setSelectionAnchor(null);
      setTokenAnchor(null);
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
  useEffect(()=>{
    const back=()=>{
      switch(backTarget(workspace)){
        case "editor":window.dispatchEvent(new Event("near:editor-close"));break;
        case "selection":setSelection([]);break;
        case "placement":cancelPlacement();break;
        case "panel":setPanel("");break;
        default:return false;
      }
      return true;
    };
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!e.defaultPrevented&&back())e.preventDefault();};
    window.addEventListener("keydown",key);
    return()=>window.removeEventListener("keydown",key);
  },[workspace]);
  const joinRoute=()=>run(async()=>{
    const role=params.get("role");
    const endpoint=role==="master-recovery"?"recovery/master/redeem":role==="recovery"?"recovery/redeem":"join";
    const r=await api(endpoint,{gameId:params.get("game"),key:params.get("key"),...(endpoint==="join"?{role:role==="screen"?"screen":"player"}:{})});
    login(r.auth,r.state?.name);
  });
  useEffect(()=>{if(params.get("role")==="screen"&&!auth)void joinRoute();},[route]);
  const openLocation = (id: string) => {
    transferFrom.current = null;
    setViewId(id);
    dispatch({type:"reset"});
  };
  const find = (t: Token) => {
    if (!t.locationId) {
      setError("Токен ещё не размещён на карте");
      return;
    }
    const l = state?.locations.find((l) => l.id === t.locationId);
    if (!l) {
      setError("Локация недоступна");
      return;
    }
    openLocation(l.id);
    const viewport = { width: innerWidth, height: innerHeight };
    const readableZoom = 18 / Math.max(0.0001, tokenRadius(t, l, 1) * fit(l, viewport));
    setCameras((cs) => ({
      ...cs,
      [l.id]: constrainCamera({ x: t.x, y: t.y, zoom: Math.max(cs[l.id]?.zoom ?? 1, readableZoom) }, l, viewport),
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
    const kind=panel==="screen"?"screen":"player";
    if(!(kind==="screen"?invite.screen:invite.invite)){setQr("");return;}
    const url = links(kind);
    QRCode.toDataURL(url, {
      width: 200,
      margin: 1,
      color: { dark: "#172422", light: "#ffffff" },
    })
      .then(setQr)
      .catch(() => setError("Не удалось создать QR-код"));
  }, [invite, panel, auth?.gameId]);
  const ensureLinks = (kind:"player"|"screen"="player",rotate=false) =>
    run(async () => {
      if(!auth||auth.role!=="master")return;
      if(!rotate&&(kind==="player"?invite?.invite:invite?.screen))return;
      const r=await api<Partial<{invite:string;screen:string}>>("invitations",{kind},auth);
      const next={invite:invite?.invite??"",screen:invite?.screen??"",...r};
      setInvite(next);localStorage.setItem("near:links:"+auth.gameId,JSON.stringify(next));
    });
  const revokeScreens=()=>void run(async()=>{
    if(!auth||auth.role!=="master")return;
    if(!window.confirm("Отключить все экраны? Старые ссылки и доступы перестанут работать. Для подключения используйте новую ссылку."))return;
    const r=await api<{screen:string}>("screens/revoke",{},auth);
    const next={invite:invite?.invite??"",screen:r.screen};setInvite(next);localStorage.setItem("near:links:"+auth.gameId,JSON.stringify(next));setPreview(false);
  });
  const createMasterBackup=()=>void run(async()=>{
    if(!auth||auth.role!=="master")return;
    if(!window.confirm("Создать новую резервную ссылку? Предыдущая перестанет работать. Храните её в защищённом месте."))return;
    const r=await api<{key:string}>("recovery/master/issue",{},auth);
    setMasterBackup(location.origin+"/#"+new URLSearchParams({game:auth.gameId,role:"master-recovery",key:r.key}));
    setPanel("master-backup");
  });
  const createRecovery=(token:Token)=>void run(async()=>{
    if(!auth||!token.owner)return;
    const r=await api<{key:string;expires:number}>("recovery/issue",{participantId:token.owner},auth);
    setRecoveryLink({name:token.name,expires:r.expires,url:location.origin+"/#"+new URLSearchParams({game:auth.gameId,role:"recovery",key:r.key})});
    setPanel("recovery");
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
      f.append(
        "name",
        file.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 80) || "Новая локация",
      );
      const l = await api("upload", f, auth!);
      setViewId(l.id);
      setEditor({ kind: "location", obj: l });
    });
  const tap = async (p: Point) => {
    if (editor || busy) return;
    if (tool.kind === "groupMove" && loc && master && tool.locationId === loc.id) {
      setTool({ ...tool, positions: groupPlacement(tool.tokens, loc, p) });
    } else if (tool.kind === "move" && loc) {
      const t = state!.tokens.find((t) => t.id === tool.token.id);
      if (
        t &&
        (await send({
          type: "token.move",
          id: t.id,
          version: tool.token.version,
          positionVersion: tool.token.positionVersion ?? 0,
          locationId: loc.id,
          ...p,
        }))
      ) {
        transferFrom.current = null;
        setTool({ kind: "view" });
      }
    } else if (tool.kind === "markMove") {
      const m = tool.mark;
      if (state!.marks.some(x => x.id === m.id)) {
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
        if (file?.size && !f.get("removeImage")) {
          const data = new FormData();
          data.append("image", file);
          image = (await api("upload?kind=token", data, auth!)).image;
        }
        if (f.get("removeImage")) image = undefined;
        if (!master && obj) {
          const token = obj as Token;
          ok = await send({ type: "token.appearance", id: token.id,
            appearanceVersion: token.appearanceVersion ?? 0,
            name: f.get("name"), color: f.get("color"), image });
        } else ok = await send({
          type: obj ? "token.update" : "token.create",
          ...(obj ? { id: obj.id, version: obj.version } : {}),
          ...(!obj ? { owner: f.get("owner") || null } : {}),
          name: f.get("name"),
          color: f.get("color"),
          size: (obj as Token)?.size ?? 40,
          sizeMultiplier: Number(f.get("sizeMultiplier")),
          image,
        });
      } else if (editor.kind === "location" && obj) {
        const old=obj as Location;
        const file=f.get("replacement") as File;
        if(file?.size){
          if(!window.confirm("Заменить изображение? Токены и рисунки сохранят относительные координаты. Если планировка изменилась, проверьте их положение."))return;
          const data=new FormData();
          data.append("image",file);data.append("name",String(f.get("name")));data.append("version",String(old.version));data.append("tokenSize",String(previewTokenSize));
          await api<Location>("upload?replace="+encodeURIComponent(old.id),data,auth!);
          ok=true;
        }else ok = await send({
          ...obj,
          type: "location.update",
          name: f.get("name"),
          published: old.published,
          tokenSize: previewTokenSize,
        });
      } else if (editor.kind === "note") {
        const m = obj as Mark | undefined;
        ok = await send({
          type: m ? "mark.update" : "mark.create",
          ...(m ? { id: m.id, version: m.version } : {locationImage:loc!.image}),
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
        setTool(
          panel === "draw" && editor.kind === "note"
            ? { kind: "note" }
            : { kind: "view" },
        );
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
  if(!auth)return <GameHome key={route} busy={busy} error={error} params={params} onNavigate={navigate}
    onResume={login} onJoin={()=>void joinRoute()} onCreate={name=>void run(async()=>{
      const r=await api("games",{name});localStorage.setItem("near:links:"+r.auth.gameId,JSON.stringify({invite:r.invite,screen:r.screen}));
      login(r.auth,name);
    })}/>;
  if(status==="denied"||(!state&&!screen))return <main className="welcome"><section className="welcome-card">
    <h1>{status==="denied"?"Доступ недействителен":"Подключение к игре"}</h1>
    <p>{status==="denied"?auth.role==="master"?"Используйте сохранённую резервную ссылку мастера.":"Доступ был отозван или перенесён. Попросите мастера восстановить его.":status==="offline"?"Нет связи с сервером. Подключение повторяется автоматически.":"Загружаем состояние игры…"}</p>
    <Button onClick={()=>navigate("")}>К списку игр</Button>
  </section></main>;
  if (auth.role === "player" && state && !own) return (
    <main className="welcome">
      <section className="welcome-card player-claim">
        <h1>Выберите свой токен</h1>
        <p>{state.name}</p>
        <div className="player-claim-list">
          {state.tokens.map(t => <button key={t.id} className="token-library-row" disabled={!!t.owner || status !== "online" || busy} onClick={() => void run(() => send({ type: "token.claim", id: t.id }))}>
            <span className="token-library-avatar" style={{ background: t.color }}>{t.image ? <Thumbnail url={t.image} auth={auth} /> : t.name.charAt(0).toUpperCase()}</span>
            <strong>{t.name}</strong><small>{t.owner ? "Занят" : "Выбрать"}</small>
          </button>)}
          {!state.tokens.some(t => !t.owner) && <p className="muted">Ожидаем свободный токен от мастера.</p>}
        </div>
        <Button onClick={()=>navigate("")}>К списку игр</Button>
        {error && <div role="alert">{error}</div>}
      </section>
    </main>
  );
  const locations = orderedLocations(state?.locations ?? []);
  const selected =
    selection.length === 1
      ? (state?.tokens.find((t) => t.id === selection[0].id) ??
        state?.marks.find((m) => m.id === selection[0].id) ??
        null)
      : null;
  return (
    <main
      data-mode={panel === "draw" ? "draw" : panel === "tokens" ? "tokens" : "view"}
      data-token-selected={!!selected && isToken(selected)}
      data-editing={!!editor}
      data-ui-size={uiSize}
      className={
        "workspace " +
        (!master ? "player-workspace " : "") +
        (screen ? "screen-mode" : "")
      }
    >
      {loc && state ? (
        <MapCanvas
          key={loc.id+":"+loc.image}
          auth={auth}
          location={displayedLocation!}
          previewTokens={sizePreviewTokens}
          selectedTokenId={selected && isToken(selected) ? selected.id : undefined}
          onTokenAnchor={setTokenAnchor}
          tokens={state.tokens.filter((t) => t.locationId === loc.id)}
          marks={state.marks.filter((m) => m.locationId === loc.id)}
          camera={camera}
          onCamera={onCamera}
          tool={screen || editor ? { kind: "view" } : tool}
          readonly={screen || (!!editor && editor.kind!=="location")}
          onTap={tap}
          onDraw={async (m) => {
            await send({ type: "mark.create", ...m, locationImage:loc.image });
          }}
          onErase={(locationId, marks) => void send({type:"mark.erase",locationId,marks})}
          onLive={sendLive}
          realtime={realtime && !editor && status==="online"}
          liveEvents={liveEvents}
          onSelect={(objs, point) => {
            if (editor) return;
            if (objs[0]?.id !== selection[0]?.id) setTokenAnchor(null);
            setSelection(objs);
            if(objs.length)setSelectionAnchor(point);
          }}
          onError={setError}
        />
      ) : (
        <div className="empty-map">
          <div className="empty-map-symbol">
            <MapIcon size={36} />
          </div>
          <h1>
            {status !== "online"
              ? "Подключаемся к игре…"
              : screen
                ? "Ожидаем карту мастера"
                : master
                  ? "Начните с картинки"
                  : own ? "Мастер ещё не разместил ваш токен" : "Ожидаем подключения"}
          </h1>
          <p>
            {status === "online" &&
              (screen
                ? "Карта появится здесь автоматически."
                : master
                  ? "Любое изображение станет местом вашей игры."
                  : "Назначенная карта появится здесь автоматически.")}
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
          <button
            disabled={!master}
            className="map-info"
            onClick={() => {
              cancelPlacement();
              setPanel(panel === "locations" ? "" : "locations");
              setSelection([]);
            }}
            aria-label={
              "Локации: " + (loc?.name ?? state?.name ?? "Карта игры")
            }
          >
            <strong>{loc?.name ?? state?.name ?? "Карта игры"}</strong>
            <small>
              <span className={"status-dot " + status} aria-hidden="true" />
              {master ? "Мастер" : "Игрок"}
              
              <span className="sr-only">
                {" "}
                ·{" "}
                {status === "online"
                  ? pending
                    ? "Сохраняем"
                    : "На связи"
                  : "Нет связи"}
              </span>
            </small>
          </button>
          <Button
            className="session-more"
            icon={Ellipsis}
            aria-label="Дополнительно"
            active={panel === "game"}
            onClick={() => {
              cancelPlacement();
              setPanel(panel === "game" ? "" : "game");
              setSelection([]);
            }}
          />
          {panel !== "draw" && panel !== "tokens" && (
            <nav className="toolbar" aria-label="Инструменты карты">
              {[
                ...(master || !own
                  ? [
                      {
                        id: "tokens",
                        icon: Users,
                        label: master ? "Токены" : "Выбрать токен",
                      },
                    ]
                  : []),
                { id: "draw", icon: Pencil, label: "Разметка" },
                ...(master
                  ? [{ id: "screen", icon: Monitor, label: "Экран" }]
                  : []),
              ].map((i) => (
                <Button
                  key={i.id}
                  active={panel === i.id}
                  disabled={i.id==="draw"&&(!loc||status!=="online")}
                  title={i.label}
                  icon={i.icon}
                  onClick={() => {
                    cancelPlacement();
                    setPanel(panel === i.id ? "" : i.id);
                    if (i.id === "screen") void ensureLinks("screen");
                    setSelection([]);
                    if (i.id === "draw" && panel !== "draw")
                      setTool({ kind: "free", color, width });
                    else setTool({ kind: "view" });
                  }}
                >
                  {i.label}
                </Button>
              ))}
              <div className="toolbar-divider" />
              <Button
                icon={LocateFixed}
                className={master ? "master-find-self" : ""}
                disabled={!own}
                onClick={() => own && (own.locationId ? find(own) : setEditor({kind: "token", obj: own}))}
              >
                {own && !own.locationId ? "Изменить токен" : "Мой токен"}
              </Button>
            </nav>
          )}
          {panel === "game" && (
            <Panel title="Дополнительно" onClose={() => setPanel("")}>
              <p className="muted">{state?.name}</p>
              <span className={"connection " + status} role="status">
                {status === "online"
                  ? pending
                    ? "Сохраняем…"
                    : "Все изменения сохранены"
                  : status === "connecting"
                    ? "Подключение…"
                    : "Нет связи"}
              </span>
              <Field label="Размер интерфейса">
                <select
                  value={uiSize}
                  onChange={(e) => {
                    setUiSize(e.target.value);
                    localStorage.setItem("near:ui-size", e.target.value);
                  }}
                >
                  <option value="auto">Авто — под устройство</option>
                  <option value="compact">Компактный</option>
                  <option value="large">Крупный</option>
                </select>
              </Field>
              <div className="context-actions game-actions">
                {master&&<Button disabled={busy||status!=="online"} onClick={()=>{setMasterBackup(null);setPanel("master-backup");}}>Резервный доступ мастера</Button>}
                <Button
                  icon={Maximize}
                  disabled={!loc}
                  onClick={() => {
                    if (loc) onCamera(initialCamera(loc));
                    setPanel("");
                  }}
                >
                  Показать всю карту
                </Button>
                {master && (
                  <>
                    <Button
                      icon={Link}
                      onClick={() => {
                        setPanel("invite");
                        void ensureLinks();
                      }}
                    >
                      Пригласить игроков
                    </Button>
                  </>
                )}
                <Button
                  icon={LogOut}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Выйти из игры? Доступ сохранится на этом устройстве.",
                      )
                    ) {
                      navigate("");
                    }
                  }}
                >
                  Выйти из игры
                </Button>
              </div>
            </Panel>
          )}

          {tool.kind !== "view" && panel !== "draw" && (
            <div className="action-hint">
              <span>
                {tool.kind === "move"
                  ? "Нажмите, куда поставить «" + tool.token.name + "»"
                  : tool.kind === "groupMove"
                    ? tool.positions ? "Проверьте положение группы" : "Нажмите, где разместить группу"
                    : tool.kind === "markMove"
                    ? "Выберите новое положение"
                    : tool.kind === "note"
                      ? "Нажмите, где поставить пометку"
                      : "Один палец рисует · Два двигают карту"}
              </span>
              {tool.kind === "groupMove" && tool.positions && <Button className="primary" disabled={busy || status !== "online"}
                onClick={() => void run(async () => {
                  if (tool.kind !== "groupMove" || !tool.positions || tool.locationId !== loc?.id) return;
                  if (await send({ type: "token.transferGroup", locationId: tool.locationId, placements: tool.positions })) {
                    transferFrom.current = null; setTool({ kind: "view" });
                  }
                })}>Перенести ({tool.tokens.length})</Button>}
              <Button disabled={busy} onClick={cancelPlacement}>Отмена</Button>
            </div>
          )}
          {panel === "transfer" && master && transferToken && (
            <Panel title="В другую локацию" onClose={() => {setPanel(""); setTransferToken(null);}}>
              <p className="panel-footnote">{transferToken.name}: выберите карту, затем точку. До размещения токен останется на прежнем месте.</p>
              <div className="panel-list">
                {locations.filter(l => l.id !== transferToken.locationId).map(l => (
                  <button className="location-open" key={l.id} onClick={() => {
                    transferFrom.current = loc?.id ?? null;
                    setViewId(l.id); setSelection([]); setPanel("");
                    setTool({ kind: "move", token: transferToken }); setTransferToken(null);
                  }}>
                    <Thumbnail auth={auth} url={l.thumbnail} />
                    <span><strong>{l.name}</strong></span>
                    <ArrowRight size={18}/>
                  </button>
                ))}
                {!locations.some(l => l.id !== transferToken.locationId) && <p className="muted">Сначала загрузите ещё одну локацию.</p>}
              </div>
            </Panel>
          )}
          {panel === "group-transfer" && master && groupTarget && (
            <Panel title={"Переместить в «" + groupTarget.name + "»"} onClose={() => { setPanel(""); setGroupTarget(null); }}>
              <p className="muted">Выберите токены игроков, в том числе тех, кто сейчас не подключён.</p>
              <div className="panel-list">
                {state?.tokens.filter(t => t.purpose === "player" && t.locationId !== groupTarget.id).map(t => (
                  <label className="checkbox" key={t.id}>
                    <input type="checkbox" checked={groupSelected.includes(t.id)}
                      onChange={e => setGroupSelected(ids => e.target.checked ? [...ids, t.id] : ids.filter(id => id !== t.id))} />
                    <span>{t.name}</span>
                  </label>
                ))}
                {!state?.tokens.some(t => t.purpose === "player" && t.locationId !== groupTarget.id) && <p className="muted">Нет токенов для переноса.</p>}
              </div>
              <Button className="wide" onClick={() => {
                const ids = state?.tokens.filter(t => t.purpose === "player" && t.locationId !== groupTarget.id).map(t => t.id) ?? [];
                setGroupSelected(ids.every(id => groupSelected.includes(id)) ? [] : ids);
              }}>Выбрать или снять все</Button>
              <Button className="primary wide" disabled={!groupSelected.length || status !== "online"} onClick={() => {
                const tokens = state?.tokens.filter(t => groupSelected.includes(t.id) && t.purpose === "player" && t.locationId !== groupTarget.id) ?? [];
                if (!tokens.length) return;
                transferFrom.current = loc?.id ?? null;
                setViewId(groupTarget.id); setSelection([]); setPanel("");
                setTool({ kind: "groupMove", tokens, locationId: groupTarget.id });
                setGroupTarget(null);
              }}>Выбрать место</Button>
            </Panel>
          )}
          {panel === "locations" && master && <LocationLibrary auth={auth} locations={locations} tokens={state?.tokens??[]}
            currentId={loc?.id} broadcastId={state?.broadcast.locationId} online={status==="online"} busy={busy}
            onOpen={l=>openLocation(l.id)} onEdit={l=>{openLocation(l.id);setEditor({kind:"location",obj:l});}}
            onTransfer={l=>{setGroupTarget(l);setGroupSelected([]);setPanel("group-transfer");}}
            onReorder={locations=>send({type:"location.reorder",locations})}
            onRemove={l=>void remove(l,"locations")} onUpload={f=>void uploadLocation(f)} onClose={()=>setPanel("")}/>}
          {panel === "tokens" && (
            <TokenLibrary tokens={state?.tokens ?? []} participants={state?.participants ?? []} locations={locations}
              auth={auth} online={status === "online"}
              onClose={() => setPanel("")}
              onCreate={() => setEditor({ kind: "token" })}
              onChoose={(t) => {
                if (t.locationId && state?.locations.some(l => l.id === t.locationId)) find(t);
                setSelection([t]);
                setSelectionAnchor(null);
              }} />
          )}
          {panel === "draw" && (
            <section className="drawing-workbench" aria-label="Режим разметки">
              <div className="drawing-heading">
                <Button
                  icon={Check}
                  onClick={() => {
                    setTool({ kind: "view" });
                    setPanel("");
                  }}
                >
                  Готово
                </Button>
                <span>Разметка</span>
                <Button
                  icon={Undo2}
                  aria-label="Отменить последнее"
                  disabled={status !== "online" || !loc || !state?.history?.[loc.id]?.undo}
                  onClick={() => loc && send({ type: "undo", locationId:loc.id })}
                />
                <Button icon={Redo2} aria-label="Повторить последнее"
                  disabled={status !== "online" || !loc || !state?.history?.[loc.id]?.redo}
                  onClick={() => loc && send({type:"redo",locationId:loc.id})} />
              </div>
              <div
                className="tool-grid"
                role="toolbar"
                aria-label="Инструменты разметки"
              >
                {(
                  [
                    { kind: "note", label: "Текст", icon: MapPin },
                    { kind: "free", label: "Карандаш", icon: Pencil },
                    { kind: "arrow", label: "Стрелка", icon: MoveUpRight },
                    { kind: "line", label: "Линия", icon: Slash },
                    { kind: "circle", label: "Круг", icon: Circle },
                    { kind: "rect", label: "Прямоугольник", icon: Square },
                    { kind: "erase", label: "Ластик", icon: Eraser },
                  ] as const
                ).map((t) => (
                  <Button
                    key={t.kind}
                    icon={t.icon}
                    title={t.label}
                    active={tool.kind === t.kind}
                    disabled={!loc || status !== "online"}
                    onClick={() => {
                      setTool(
                        t.kind === "note" || t.kind === "erase"
                          ? { kind: t.kind }
                          : { kind: t.kind, color, width },
                      );
                      setSelection([]);
                    }}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
              {tool.kind !== "erase" && <div className="drawing-options">
                <div
                  className="color-swatches"
                  role="group"
                  aria-label="Цвет разметки"
                >
                  {palette.map((c) => (
                    <button
                      key={c}
                      className={
                        "color-swatch" + (color === c ? " selected" : "")
                      }
                      style={{ background: c }}
                      aria-label={"Цвет " + c}
                      aria-pressed={color === c}
                      onClick={() => {
                        setColor(c);
                        if ("color" in tool) setTool({ ...tool, color: c });
                      }}
                    />
                  ))}
                </div>
                <input
                  className="drawing-custom"
                  type="color"
                  aria-label="Другой цвет разметки"
                  value={color}
                  onChange={(e) => {
                    setColor(e.target.value);
                    if ("color" in tool)
                      setTool({ ...tool, color: e.target.value });
                  }}
                />
                <div
                  className="stroke-presets"
                  role="group"
                  aria-label="Толщина линии"
                >
                  {[
                    { value: 2, label: "Тонкая" },
                    { value: 4, label: "Обычная" },
                    { value: 8, label: "Толстая" },
                  ].map((p) => (
                    <Button
                      key={p.value}
                      active={width === p.value}
                      onClick={() => {
                        setWidth(p.value);
                        if ("width" in tool)
                          setTool({ ...tool, width: p.value });
                      }}
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
              </div>}
              {tool.kind === "erase" && <p className="drawing-tip">Коснитесь или проведите по рисункам. Два пальца — перемещение карты.</p>}
            </section>
          )}
          {(panel === "invite" || panel === "screen") && master && (
            <Panel
              title={panel === "screen" ? "Общий экран" : "Пригласить игроков"}
              onClose={() => setPanel("")}
            >
              <p className="muted">
                {panel === "screen"
                  ? "Откройте экран на телевизоре. Выберите карту для показа кнопкой ниже. Подготовка других карт не меняет показ."
                  : "Отправьте ссылку или покажите QR-код. Регистрация не нужна."}
              </p>
              {panel === "screen" && (
                <div className="display-actions">
                  <p className="screen-presence" role="status">Экранов на связи: {state?.screenCount??0}</p>
                  <p className="muted">
                    {state?.broadcast.locationId
                      ? "Сейчас: " +
                        (state.locations.find(
                          (l) => l.id === state.broadcast.locationId,
                        )?.name ?? "Карта")
                      : "Показ остановлен"}
                  </p>
                  <Button
                    className="primary wide"
                    icon={Monitor}
                    disabled={!loc || status !== "online" || busy}
                    onClick={() =>
                      run(async () => {
                        if (loc && camera)
                          await send({
                            type: "display.select",
                            locationId: loc.id,
                            camera,
                          });
                      })
                    }
                  >
                    Показать текущую карту
                  </Button>
                  <Button
                    className="wide"
                    disabled={
                      !state?.broadcast.locationId ||
                      status !== "online" ||
                      busy
                    }
                    onClick={() =>
                      run(async () => {
                        await send({ type: "display.stop" });
                      })
                    }
                  >
                    Остановить показ
                  </Button>
                  <Button className="wide" danger disabled={busy||status!=="online"} onClick={revokeScreens}>Отключить все экраны</Button>
                  <Button className="wide" icon={Monitor} onClick={()=>setPreview(!preview)}>{preview?"Закрыть предпросмотр":"Предпросмотр показа"}</Button>
                  {preview&&<ScreenPreview auth={auth} state={state} liveEvents={liveEvents} onError={setError}/>}
                </div>
              )}
              {(panel==="screen"?invite?.screen:invite?.invite) ? (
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

                    </>
                  )}
                </>
              ) : (
                <Button className="wide" disabled={busy||status!=="online"} onClick={()=>void ensureLinks(panel==="screen"?"screen":"player")}>Создать ссылку</Button>
              )}
              <Button className="wide" disabled={busy||status!=="online"} onClick={()=>{
                if(window.confirm("Заменить ссылку? Старые приглашения этого типа перестанут работать, уже подключённые участники сохранят доступ."))void ensureLinks(panel==="screen"?"screen":"player",true);
              }}>Обновить ссылку</Button>
              <p className="panel-footnote">Приглашение не передаёт права мастера. Обновление ссылки не отключает уже подключённых участников.</p>
            </Panel>
          )}
          {panel==="master-backup"&&master&&<Panel title="Резервный доступ мастера" onClose={()=>{setMasterBackup(null);setPanel("");}}>
            <p className="muted">Сохраните резервную ссылку в защищённом месте, например в менеджере паролей. Она даёт полные права мастера, действует один раз и не имеет срока действия. Не отправляйте её игрокам.</p>
            {masterBackup?<><input readOnly aria-label="Резервная ссылка мастера" value={masterBackup}/><Button icon={Copy} className="primary wide" onClick={()=>void copy(masterBackup)}>Скопировать резервную ссылку</Button><p>После восстановления создайте новую ссылку.</p></>:<Button className="primary wide" disabled={busy||status!=="online"} onClick={createMasterBackup}>Создать новую резервную ссылку</Button>}
          </Panel>}
          {panel==="recovery"&&master&&recoveryLink&&<Panel title={"Восстановление: "+recoveryLink.name} onClose={()=>{setRecoveryLink(null);setPanel("");}}>
            <p className="muted">Передайте ссылку только этому игроку. Она действует 15 минут и один раз. После использования старое устройство потеряет доступ, а токен и разметка останутся у игрока.</p>
            <input readOnly aria-label="Одноразовая ссылка восстановления" value={recoveryLink.url}/>
            <Button icon={Copy} className="primary wide" disabled={Date.now()>=recoveryLink.expires} onClick={()=>void copy(recoveryLink.url)}>Скопировать ссылку</Button>
          </Panel>}
          {!editor && selection.length > 0 && <ObjectContext selection={selection} auth={auth} state={state}
            currentId={loc?.id} online={status==="online"&&!busy} anchor={selectionAnchor} tokenAnchor={tokenAnchor}
            onClose={()=>setSelection([])} onSelect={obj=>setSelection([obj])} onLocate={find}
            onEdit={obj=>setEditor({kind:isToken(obj)?"token":obj.kind==="note"?"note":"mark",obj})}
            onMove={obj=>setTool(isToken(obj)?{kind:"move",token:obj}:{kind:"markMove",mark:obj})}
            onTransfer={token=>{setTransferToken(token);setPanel("transfer");}}
            onAssign={(token,owner)=>send({type:"token.assign",id:token.id,owner})}
            onRecovery={createRecovery}
            onRemove={obj=>void remove(obj,isToken(obj)?"tokens":"marks")}/>}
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
              preview={editor.kind === "location"}
              changed={editor.kind === "location" &&
                previewTokenSize !== ((editor.obj as Location).tokenSize ?? defaultTokenDiameter(editor.obj as Location))}
            >
              {editor.kind === "token" && (
                <>
                  <TokenAppearanceFields key={editor.obj?.id ?? "new"} token={editor.obj as Token | undefined} auth={auth} defaultColor={palette[(state?.tokens.length ?? 0) % palette.length]} />
                  {master && <><Field label="Размер токена">
                    <select
                      name="sizeMultiplier"
                      defaultValue={(editor.obj as Token)?.sizeMultiplier ?? 1}
                    >
                      <option value="1">Стандартный · ×1</option>
                      <option value="1.5">Крупный · ×1,5</option>
                      <option value="2">Большой · ×2</option>
                    </select>
                  </Field>
                  <p className="panel-footnote">
                    Базовый размер задаёт мастер для каждой локации.
                  </p></>}
                  {!editor.obj && (
                    <Field label="Кто управляет токеном">
                      <select name="owner" defaultValue="">
                        <option value={auth.participantId}>
                          Только мастер (NPC и объекты)
                        </option>
                        <option value="">
                          Свободный — игрок может выбрать
                        </option>
                        {state?.participants
                          .filter(
                            (p) =>
                              p.role === "player" &&
                              !state.tokens.some((t) => t.owner === p.id),
                          )
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                </>
              )}
              {editor.kind === "location" && (
                <>
                  <Field label="Название">
                    <input name="name" required maxLength={80}
                      defaultValue={(editor.obj as Location)?.name} />
                  </Field>
                  <Field label="Заменить изображение">
                    <input type="file" name="replacement" accept="image/*" disabled={busy||status!=="online"}/>
                  </Field>
                  <p className="panel-footnote">При замене карты положение объектов сохраняется относительно её границ.</p>
                  <Field label="Стандартный размер токенов">
                    <input type="range" min="0" max="100" step="0.5"
                      aria-valuetext={Math.round(previewTokenSize / defaultTokenDiameter(editor.obj as Location) * 100) + "% от стандартного"}
                      value={tokenSizeSlider(previewTokenSize)}
                      onChange={e => setPreviewTokenSize(diameterFromSlider(Number(e.target.value)))} />
                  </Field>
                  <div className="token-scale-hints"><span>Меньше</span><span>Больше</span></div>
                  <p className="panel-footnote">
                    Сравните примерные фишки с картой. Изменение действует только на эту локацию.
                  </p>
                  <Button type="button" onClick={() => setPreviewTokenSize(defaultTokenDiameter(editor.obj as Location))}>
                    Сбросить размер
                  </Button>
                  <details className="location-details">
                    <summary>Управление локацией</summary>
                    <Button type="button" danger icon={Trash2}
                      onClick={() => remove(editor.obj as Location, "locations")}>
                      Удалить локацию
                    </Button>
                  </details>
                </>
              )}
              {editor.kind === "note" && (
                <>
                  <Field label="Подпись">
                    <input
                      name="text"
                      maxLength={120}
                      required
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
      {screen && <ScreenControls onExit={()=>navigate("")} onError={setError}/>}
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
