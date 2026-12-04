import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  Map as MapIcon,
  MapPin,
  LocateFixed,
  Plus,
  Minus,
  Maximize,
  Monitor,
  Link,
  Upload,
  Check,
  Eraser,
  MousePointer2,
  Trash2,
  Settings,
  Copy,
  LogOut,

  ArrowRight,
  Circle,
  Square,
  MoveUpRight,
  Slash,
  UserPlus,
  House,
} from "lucide-react";
import {Users,Pencil,ChevronUp,ChevronDown,Undo2,Redo2,Ellipsis,Hand} from "./ui/RodeoIcons";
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
import { constrainCamera, fit, initialCamera, type Point } from "./map/camera";
import { tokenRadius } from "./map/tokenSize";
import { defaultTokenDiameter } from "../shared/model";
import { Button, Panel, Field } from "./ui/components";
import { TokenLibrary } from "./ui/TokenLibrary";
import type { TokenAnchor } from "./ui/tokenContextLayout";
import { MapIllustration } from "./ui/MapIllustration";
import {ObjectContext} from "./ui/ObjectContext";
import {isToken,availableOwners} from "./ui/objectActions";
import {ObjectEditor} from "./ui/ObjectEditor";
import {usePlacement} from "./map/usePlacement";
import {PlacementPanels} from "./ui/PlacementPanels";
import {useObjectEditorActions} from "./ui/useObjectEditorActions";
import {LocationLibrary, orderedLocations} from "./ui/LocationLibrary";
import {QuickDock, type QuickDockSection} from "./ui/QuickDock";
import { workspaceReducer, initialWorkspace, backTarget, masterViewLocation, type EditorState } from "./ui/workspaceState";
import {forgetScreen} from "./ui/screenSession";
import {useGameSession,useRememberSession} from "./ui/useGameSession";
import {useMapCameras} from "./map/useMapCameras";
import {ScreenPairing} from "./ui/ScreenPairing";
import {PlayerTokenClaim} from "./ui/PlayerTokenClaim";
import {PlayerTokenDock} from "./ui/PlayerTokenDock";
import {GameHome} from "./ui/GameHome";
import {ScreenControls,ScreenScene} from "./ui/ScreenDisplay";
import {ProjectorPanel} from "./ui/ProjectorPanel";
import {useProjectorBroadcast} from "./map/useProjectorBroadcast";
import {MapTools} from "./ui/MapTools";
import {SurfaceEditorContext} from "./ui/Surface";
import {useAppearance} from "./ui/useAppearance";
import {GamePanels} from "./ui/GamePanels";
import {useGameAccess} from "./ui/useGameAccess";

const palette = [
  "#31a587",
  "#d68c49",
  "#658cdb",
  "#b878c7",
  "#e16b71",
  "#d2b74c",
];
export default function App() {
  const session=useGameSession();
  const {route,params,auth,error,setError,busy,run,login,navigate,joinRoute}=session;
  const appearance=useAppearance();
  const {uiSize}=appearance;
  const [viewId, setViewId] = useState<string | null>(null),
    [libraryExpanded,setLibraryExpanded]=useState(true),
    [quickDock,setQuickDock]=useState<QuickDockSection|null>(null),
    [libraryTokenId,setLibraryTokenId]=useState<string|null>(null),
    [previewTokenSize, setPreviewTokenSize] = useState(80),
    [color, setColor] = useState(palette[0]),
    [width, setWidth] = useState(4);
  const [workspace, dispatch] = useReducer(workspaceReducer, initialWorkspace);
  const {panel,tool,selection,selectionAnchor,tokenAnchor,editor}=workspace;
  const libraryOpen=panel==="locations"||panel==="tokens";
  const setPanel=useCallback((value:string)=>dispatch({type:"panel",value}),[]);
  const setTool=useCallback((value:Tool)=>dispatch({type:"tool",value}),[]);
  const setSelection=useCallback((value:(Token|Mark)[])=>dispatch({type:"selection",value}),[]);
  const setSelectionAnchor=useCallback((value:Point|null)=>dispatch({type:"selectionAnchor",value}),[]);
  const setTokenAnchor=useCallback((value:TokenAnchor|null)=>dispatch({type:"tokenAnchor",value}),[]);
  const setEditor=useCallback((value:EditorState|null)=>dispatch({type:"editor",value}),[]);
  const { state, status, pending, send, sendLive, realtime, liveEvents } = useSync(auth, setError),
    screen = auth?.role === "screen",
    master = auth?.role === "master";
  useRememberSession(auth,state);
  const dockTokens = (state?.tokens ?? []).filter(t => master || t.owner === auth?.participantId);
  const claimableTokens=auth?.role==="player"?state?.claimableTokens??[]:[];
  const claimPrompted=useRef(false);
  useEffect(()=>{claimPrompted.current=false;},[auth?.gameId,auth?.participantId]);
  const own = auth?.role === "player" ? state?.tokens.find(t => t.owner === auth.participantId&&!t.sceneStatus) : undefined;
  const canEditScene=master || dockTokens.some(t=>!t.sceneStatus&&t.locationId===state?.activeSceneId);

  useEffect(()=>{
    setQuickDock(null);setLibraryTokenId(null);
    setViewId(null);
  },[auth?.gameId,auth?.participantId,auth?.secret]);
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
  const currentId = screen ? state?.broadcast.locationId : master ? masterViewLocation(viewId,editor) : state?.activeSceneId;
  const loc = state?.locations.find((l) => l.id === currentId);
  const sceneTokens=useMemo(()=>state?.tokens.filter(t=>t.locationId===currentId)??[],[state?.tokens,currentId]);
  const sceneMarks=useMemo(()=>state?.marks.filter(m=>m.locationId===currentId)??[],[state?.marks,currentId]);
  const {cameras,setCameras,mapViewport,onMapViewport,camera,cameraAspect}=useMapCameras({auth,state,loc,own,currentId,onGeometryChange:()=>{setTool({kind:"view"});setSelection([]);}});
  const placement=usePlacement({auth,state,loc,tool,panel,editor,master,online:status==="online",busy,canEditScene,setTool,setEditor,setViewId,setPanel,setSelection,send,setError});
  const {cancelPlacement,tap,openTransfer,openGroupTransfer,resetPlacement}=placement;
  useEffect(()=>{
    if(status!=="online"){cancelPlacement();dispatch({type:"offline"});}
  },[status]);
  useEffect(()=>{dispatch({type:"reset"});resetPlacement();setLibraryExpanded(false);},[auth?.gameId,auth?.participantId,auth?.secret]);
  useEffect(()=>{dispatch({type:"scene-changed",master});if(!master)resetPlacement();},[state?.sceneVersion,master]);
  useEffect(()=>{
    if(auth?.role!=="player"||status!=="online"||!state||dockTokens.length||!claimableTokens.length||claimPrompted.current||panel||editor)return;
    claimPrompted.current=true;setPanel("claim");
  },[auth?.role,auth?.gameId,auth?.participantId,status,state?.id,dockTokens.length,claimableTokens.length,panel,editor]);
  useEffect(()=>{if(auth?.role==="player"&&dockTokens.length&&panel==="claim")setPanel("");},[auth?.role,dockTokens.length,panel]);
  useEffect(()=>{
    if(state&&auth)dispatch({type:"prune",state,actor:auth.participantId,master,locationId:currentId});
  },[state,auth?.participantId,master,currentId]);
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
  const onCamera = useCallback(
    (c: Camera) => {
      if (!loc || screen) return;
      setSelection([]);
      setSelectionAnchor(null);
      setTokenAnchor(null);
      setCameras((v) => ({ ...v, [loc.id]: c }));
    },
    [loc?.id, screen],
  );
  useProjectorBroadcast({auth,state,enabled:master&&status==="online"&&!editor,locationId:loc?.id,camera,aspect:cameraAspect,viewportReady:!!loc&&mapViewport?.id===loc.id,send});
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
  const openLocation = (id: string) => {
    resetPlacement();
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
    const viewport = mapViewport?.id===l.id?mapViewport:{ width: innerWidth, height: innerHeight };
    const readableZoom = 18 / Math.max(0.0001, tokenRadius(t, l, 1) * fit(l, viewport));
    setCameras((cs) => ({
      ...cs,
      [l.id]: constrainCamera({ x: t.x, y: t.y, zoom: Math.max(cs[l.id]?.zoom ?? 1, readableZoom) }, l, viewport),
    }));
  };
  const access=useGameAccess({auth,run,setPanel,setError});
  const {links,ensureLinks,revokeScreens,createRecovery,copy}=access;
  const {uploadLocation,saveEditor}=useObjectEditorActions({auth,editor,loc,previewTokenSize,master,online:status==="online",run,send,setEditor,setViewId});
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
  if(!auth&&params.get("role")==="screen"&&!params.get("key"))return <ScreenPairing onConnect={login} onBack={()=>{forgetScreen();navigate("");}}/>;
  if(!auth)return <GameHome key={route} busy={busy} error={error} params={params} onNavigate={navigate}
    onResume={login} onJoin={name=>void joinRoute(name)} onCreate={name=>void run(async()=>{
      const r=await api("games",{name});localStorage.setItem("near:links:"+r.auth.gameId,JSON.stringify({invite:r.invite,screen:r.screen}));
      login(r.auth,name);
    })}/>;
  if(status==="denied"||(!state&&!screen))return <main className="welcome"><section className="welcome-card">
    <h1>{status==="denied"?"Доступ недействителен":"Подключение к игре"}</h1>
    <p>{status==="denied"?auth.role==="master"?"Используйте сохранённую резервную ссылку мастера.":"Доступ был отозван или перенесён. Попросите мастера восстановить его.":status==="offline"?"Нет связи с сервером. Подключение повторяется автоматически.":"Загружаем состояние игры…"}</p>
    <Button onClick={()=>{if(screen){forgetScreen();navigate("#role=screen");}else navigate("");}}>{screen?"Подключить экран заново":"К списку игр"}</Button>
  </section></main>;
  if(screen)return <main className="workspace screen-mode"><ScreenScene auth={auth} state={state} liveEvents={liveEvents} onError={setError} online={status==="online"}/><ScreenControls onExit={()=>{forgetScreen();navigate("#role=screen");}} onError={setError}/>{status!=="online"&&<span className="screen-connection" role="status">Соединение потеряно · Переподключаемся…</span>}{error&&<div className="toast" role="alert" onClick={()=>setError("")}>{error}</div>}</main>;
  const locations = orderedLocations(state?.locations ?? []);
  const selected =
    selection.length === 1
      ? (state?.tokens.find((t) => t.id === selection[0].id) ??
        state?.marks.find((m) => m.id === selection[0].id) ??
        null)
      : null;
  const sessionMenu=<Button className="session-more" icon={Ellipsis} aria-label="Дополнительно" active={panel==="game"}
    onClick={()=>{cancelPlacement();setPanel(panel==="game"?"":"game");setSelection([]);}}/>;
  return (
    <SurfaceEditorContext value={!!editor}><main
      data-mode={panel === "draw" ? "draw" : libraryOpen ? "library" : "view"}
      data-token-selected={!!selected && isToken(selected)}
      data-placement={tool.kind!=="view"&&panel!=="draw"}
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
          tokens={sceneTokens}
          marks={sceneMarks}
          camera={camera}
          onCamera={onCamera}
          onViewport={onMapViewport}
          tool={editor || !canEditScene || status!=="online" ? { kind: "view" } : tool}
          readonly={!!editor && editor.kind!=="location"}
          onTap={tap}
          onDraw={async (m) => {
            if(canEditScene&&status==="online"&&!editor)await send({ type: "mark.create", ...m, locationImage:loc.image });
          }}
          onErase={(locationId, marks) => {if(canEditScene&&status==="online"&&!editor)void send({type:"mark.erase",locationId,marks});}}
          onLive={sendLive}
          realtime={realtime && canEditScene && !editor && status==="online"}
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
                  : "Мастер ещё не открыл сцену"}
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
            className="map-info"
            onClick={() => {
              cancelPlacement();
              navigate("");
            }}
            aria-label={
              "К списку игр: " + (state?.name ?? "Карта игры")
            }
          >
            <House size={22} aria-hidden="true" />
            <strong className="sr-only">{loc?.name ?? state?.name ?? "Карта игры"}</strong>
            <small className="sr-only">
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
          <div className="desktop-extras">{sessionMenu}</div>
          <Button className="party-toggle" icon={Users} aria-label="Участники" active={panel === "party"} onClick={()=>{cancelPlacement();setPanel(panel === "party" ? "" : "party");}}/>
          {master&&<Button className="projector-toggle" icon={Monitor} aria-label={"Проектор / экран · "+(state?.screenCount??0)+" подключено"} active={panel==="screen"} onClick={()=>{cancelPlacement();setPanel(panel==="screen"?"":"screen");}}><span className="projector-indicator" data-online={!!state?.screenCount}/></Button>}
          {master&&loc&&<div className="scene-session"><Button active={state?.activeSceneId===loc.id} disabled={busy||status!=="online"||state?.activeSceneId===loc.id} onClick={()=>void send({type:"scene.activate",locationId:loc.id})}>{state?.activeSceneId===loc.id?"Сцена открыта":"Открыть игрокам"}</Button>{state?.activeSceneId&&<Button aria-label="Закрыть общую сцену" icon={LogOut} disabled={busy||status!=="online"} onClick={()=>void send({type:"scene.activate",locationId:null})}/>}</div>}
          {!master&&loc&&<div className="active-location-title" title={loc.name}>{loc.name}</div>}
          {!master&&loc&&!canEditScene&&<div className="observer-status" role="status">{dockTokens.length?"Наблюдение — в этой сцене нет ваших токенов":"Наблюдение — выберите или получите токен"}</div>}
          {auth.role==="player"&&panel==="claim"&&<PlayerTokenClaim auth={auth} options={claimableTokens} online={status==="online"} busy={busy||!!pending} onClose={()=>{claimPrompted.current=true;setPanel("");}} onClaim={id=>void run(async()=>{if(await send({type:"token.claim",id}))setPanel("");})}/>}
          {master&&<QuickDock auth={auth} section={quickDock} locations={locations} tokens={dockTokens}
            currentId={loc?.id} activeSceneId={state?.activeSceneId} selectedTokenId={selected&&isToken(selected)?selected.id:undefined}
            onSection={section=>{cancelPlacement();setPanel("");setSelection([]);setQuickDock(section);}}
            onManage={section=>{cancelPlacement();if(section==="tokens"&&selected&&isToken(selected))setLibraryTokenId(selected.id);setPanel(section);}}
            onLocation={l=>{cancelPlacement();openLocation(l.id);}}
            onToken={t=>{cancelPlacement();setLibraryTokenId(t.id);if(selected?.id===t.id){setSelection([]);return;}if(t.locationId&&state?.locations.some(l=>l.id===t.locationId))find(t);setSelection([t]);setSelectionAnchor(null);}}/>}
          {!master&&<PlayerTokenDock auth={auth} tokens={dockTokens} claimCount={claimableTokens.length} claimOpen={panel==="claim"} selectedId={selected?.id} onClaim={()=>{claimPrompted.current=true;setPanel(panel==="claim"?"":"claim");}} onToken={t=>{cancelPlacement();if(selected?.id===t.id){setSelection([]);return;}find(t);setSelection([t]);setSelectionAnchor(null);}}/>}
          <MapTools key={auth.gameId+":"+auth.participantId} panel={panel} tool={tool} color={color} width={width} palette={palette} enabled={!!loc&&canEditScene&&status==="online"} undo={!!loc&&!!state?.history?.[loc.id]?.undo} redo={!!loc&&!!state?.history?.[loc.id]?.redo} setPanel={setPanel} setTool={setTool} setColor={setColor} setWidth={setWidth} cancelPlacement={cancelPlacement} clearSelection={()=>setSelection([])} onUndo={()=>{if(loc)void send({type:"undo",locationId:loc.id});}} onRedo={()=>{if(loc)void send({type:"redo",locationId:loc.id});}}/>
          <GamePanels panel={panel} state={state} master={master} status={status} pending={pending} busy={busy} hasLocation={!!loc} appearance={appearance} access={access} setPanel={setPanel} setError={setError} onFit={()=>{if(loc)onCamera(initialCamera(loc));}} onExit={()=>navigate("")}/>
          <PlacementPanels auth={auth} locations={locations} tool={tool} panel={panel} master={master} online={status==="online"} busy={busy} placement={placement}/>
          {panel === "locations" && master && <LocationLibrary expanded={libraryExpanded} onExpand={()=>setLibraryExpanded(v=>!v)} auth={auth} locations={locations} tokens={state?.tokens??[]}
            currentId={loc?.id} activeSceneId={state?.activeSceneId} onActivate={l=>void send({type:"scene.activate",locationId:l.id})} broadcastId={state?.broadcast.locationId} online={status==="online"} busy={busy}
            onOpen={l=>openLocation(l.id)} onEdit={l=>setEditor({kind:"location",obj:l})}
            onTransfer={openGroupTransfer}
            onReorder={locations=>send({type:"location.reorder",locations})}
            onRemove={l=>void remove(l,"locations")} onUpload={f=>void uploadLocation(f)} onClose={()=>setPanel("")}/>}
          {panel === "tokens" && master && (
            <TokenLibrary expanded={libraryExpanded} onExpand={()=>setLibraryExpanded(v=>!v)} tokens={dockTokens} participants={state?.participants ?? []} locations={locations}
              auth={auth} online={status === "online"} busy={busy} currentId={loc?.id} initialId={libraryTokenId} onSelectionChange={setLibraryTokenId}
              onClose={() => setPanel("")}
              onCreate={() => setEditor({ kind: "token" })}
              onLocate={t=>{setLibraryTokenId(t.id);find(t);}} onEdit={t=>setEditor({kind:"token",obj:t})}
              onMove={t=>{setPanel("");setTool({kind:"move",token:t});}}
              onTransfer={openTransfer}
              onAssign={(t,owner)=>send({type:"token.assign",id:t.id,owner})}
              onRecovery={createRecovery} onRemove={t=>void remove(t,"tokens")} />
          )}
          {panel==="screen"&&master&&state&&<ProjectorPanel key={auth.gameId+":"+auth.participantId} auth={auth} state={state} online={status==="online"} busy={busy} cameraAspect={cameraAspect}
            cameraForLocation={id=>{const l=state.locations.find(l=>l.id===id);return l?(loc?.id===l.id?camera:cameras[l.id]??initialCamera(l)):undefined;}}
            send={send} run={run} liveEvents={liveEvents} screenLink={links("screen")} ensureLink={rotate=>ensureLinks("screen",rotate)} revokeScreens={revokeScreens} copy={copy} setError={setError} onClose={()=>setPanel("")}/>}
          {!editor && selection.length > 0 && <ObjectContext selection={selection} auth={auth} state={state}
            currentId={loc?.id} online={canEditScene&&status==="online"&&!busy} anchor={selectionAnchor} tokenAnchor={tokenAnchor}
            onClose={()=>setSelection([])} onSelect={obj=>setSelection([obj])} onLocate={find}
            onEdit={obj=>setEditor({kind:isToken(obj)?"token":obj.kind==="note"?"note":"mark",obj})}
            onMove={obj=>setTool(isToken(obj)?{kind:"move",token:obj}:{kind:"markMove",mark:obj})}
            onTransfer={openTransfer}
            onAssign={(token,owner)=>send({type:"token.assign",id:token.id,owner})}
            onRecovery={createRecovery}
            onRemove={obj=>void remove(obj,isToken(obj)?"tokens":"marks")}/>}
          {editor&&<ObjectEditor key={editor.kind+":"+(editor.obj?.id??"new")} editor={editor} auth={auth} state={state} master={master} online={status==="online"} busy={busy} defaultColor={palette[(state?.tokens.length??0)%palette.length]} color={color} previewTokenSize={previewTokenSize} setPreviewTokenSize={setPreviewTokenSize} onClose={()=>setEditor(null)} onSubmit={saveEditor} remove={remove}/>}
        </>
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
    </main></SurfaceEditorContext>
  );
}
