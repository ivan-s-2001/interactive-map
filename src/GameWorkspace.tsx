import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type {
  Auth,
  Camera,
  Location,
  Token,
  Mark,
} from "../shared/model";
import type {useSync} from "./sync";
import { MapCanvas, type Tool } from "./map/MapCanvas";
import { constrainCamera, fit, initialCamera, type Point } from "./map/camera";
import { tokenRadius } from "./map/tokenSize";
import { TokenLibrary } from "./ui/TokenLibrary";
import type { TokenAnchor } from "./ui/tokenContextLayout";
import {ObjectContext} from "./ui/ObjectContext";
import {isToken} from "./ui/objectActions";
import {ObjectEditor} from "./ui/ObjectEditor";
import {usePlacement} from "./map/usePlacement";
import {PlacementPanels} from "./ui/PlacementPanels";
import {useObjectEditorActions} from "./ui/useObjectEditorActions";
import {LocationLibrary, orderedLocations} from "./ui/LocationLibrary";
import {QuickDock, type QuickDockSection} from "./ui/QuickDock";
import { workspaceReducer, initialWorkspace, backTarget, masterViewLocation, type EditorState } from "./ui/workspaceState";
import type {useGameSession} from "./ui/useGameSession";
import {useMapCameras} from "./map/useMapCameras";
import {PlayerTokenClaim} from "./ui/PlayerTokenClaim";
import {PlayerTokenDock} from "./ui/PlayerTokenDock";
import {ProjectorPanel} from "./ui/ProjectorPanel";
import {useProjectorBroadcast} from "./map/useProjectorBroadcast";
import {MapTools} from "./ui/MapTools";
import {SurfaceEditorContext} from "./ui/Surface";
import type {useAppearance} from "./ui/useAppearance";
import {GamePanels} from "./ui/GamePanels";
import {canEditLocation,ownedPlayerTokens,playerParticipation,locationDeleteReason} from "../shared/permissions";
import {useGameNotifications} from "./ui/useGameNotifications";
import {interactionPolicy} from "./ui/interactionPolicy";
import {useConfirmation} from "./ui/confirmation";
import {FeedbackToast} from "./ui/FeedbackToast";
import {useGameAccess} from "./ui/useGameAccess";
import {WorkspaceHeader} from "./ui/WorkspaceHeader";
import {EmptyMap} from "./ui/EmptyMap";
import {useLocationSizePreview} from "./map/useLocationSizePreview";

const palette = [
  "#31a587",
  "#d68c49",
  "#658cdb",
  "#b878c7",
  "#e16b71",
  "#d2b74c",
];
type WorkspaceProps={auth:Auth;sync:ReturnType<typeof useSync>;session:ReturnType<typeof useGameSession>;appearance:ReturnType<typeof useAppearance>};
export function GameWorkspace({auth,sync,session,appearance}:WorkspaceProps){
  const {error,setError,busy,run,navigate}=session;
  const {confirm,cancel:cancelConfirmation}=useConfirmation();
  const {uiSize}=appearance;
  const [viewId, setViewId] = useState<string | null>(null),
    [libraryExpanded,setLibraryExpanded]=useState(true),
    [quickDock,setQuickDock]=useState<QuickDockSection|null>(null),
    [libraryTokenId,setLibraryTokenId]=useState<string|null>(null),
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
  const {state,status,pending,send,sendLive,realtime,liveEvents}=sync;
  const master=auth.role==="master";
  const dockTokens = master?(state?.tokens??[]):ownedPlayerTokens(state?.tokens??[],auth.participantId);
  const claimableTokens=auth?.role==="player"?state?.claimableTokens??[]:[];
  const claimPrompted=useRef(false);
  useEffect(()=>{claimPrompted.current=false;},[auth?.gameId,auth?.participantId]);
  const own = auth?.role === "player" ? state?.tokens.find(t => t.owner === auth.participantId&&!t.sceneStatus) : undefined;
  const canEditScene=master||!!state&&canEditLocation(state,auth.role,auth.participantId,state.activeSceneId);
  const playerMode=!master&&state?playerParticipation(state,auth.participantId):undefined;
  const {notice,dismiss}=useGameNotifications(state,auth,status);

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
  const currentId = master ? masterViewLocation(viewId,editor) : state?.activeSceneId;
  const loc = state?.locations.find((l) => l.id === currentId);
  const sceneTokens=useMemo(()=>state?.tokens.filter(t=>t.locationId===currentId)??[],[state?.tokens,currentId]);
  const sceneMarks=useMemo(()=>state?.marks.filter(m=>m.locationId===currentId)??[],[state?.marks,currentId]);
  const {cameras,setCameras,mapViewport,onMapViewport,camera,cameraAspect}=useMapCameras({auth,state,loc,own,currentId,onGeometryChange:()=>{cancelConfirmation();cancelPlacement(true);dispatch({type:"geometry-changed"});}});
  const placement=usePlacement({auth,state,loc,tool,panel,editor,master,online:status==="online",busy,canEditScene,setTool,setEditor,setViewId,setPanel,setSelection,send,setError});
  const {tap,openTransfer,openGroupTransfer,resetPlacement}=placement;
  const cancelPlacement=(force=false)=>placement.cancelPlacement(force);
  const interaction=interactionPolicy(workspace,{busy,submitting:placement.submitting,online:status==="online",canEdit:canEditScene,hasLocation:!!loc});
  useEffect(()=>{
    if(status!=="online"){cancelPlacement(true);dispatch({type:"offline"});}
  },[status]);
  useEffect(()=>{dispatch({type:"reset"});resetPlacement();setLibraryExpanded(false);},[auth?.gameId,auth?.participantId,auth?.secret]);
  useEffect(()=>{dispatch({type:"scene-changed",master});if(!master){cancelConfirmation();resetPlacement();}},[state?.sceneVersion,master,cancelConfirmation]);
  useEffect(()=>{if(!master&&!canEditScene){cancelConfirmation();resetPlacement();dispatch({type:"permission-lost"});}},[master,canEditScene,cancelConfirmation]);
  useEffect(()=>{if(!master&&!dockTokens.length)claimPrompted.current=false;},[master,dockTokens.length]);
  useEffect(()=>{
    if(auth?.role!=="player"||status!=="online"||!state||dockTokens.length||!claimableTokens.length||claimPrompted.current||panel||editor)return;
    claimPrompted.current=true;setPanel("claim");
  },[auth?.role,auth?.gameId,auth?.participantId,status,state?.id,dockTokens.length,claimableTokens.length,panel,editor]);
  useEffect(()=>{if(auth?.role==="player"&&dockTokens.length&&panel==="claim")setPanel("");},[auth?.role,dockTokens.length,panel]);
  useEffect(()=>{
    if(state&&auth)dispatch({type:"prune",state,actor:auth.participantId,master,locationId:currentId});
  },[state,auth?.participantId,master,currentId]);
  const {previewTokenSize,setPreviewTokenSize,displayedLocation,sizePreviewTokens}=useLocationSizePreview(editor,loc,camera);
  const onCamera = useCallback(
    (c: Camera) => {
      if (!loc) return;
      setSelection([]);
      setSelectionAnchor(null);
      setTokenAnchor(null);
      setCameras((v) => ({ ...v, [loc.id]: c }));
    },
    [loc?.id, setCameras],
  );
  useProjectorBroadcast({auth,state,enabled:master&&status==="online"&&!editor,locationId:loc?.id,camera,aspect:cameraAspect,viewportReady:!!loc&&mapViewport?.id===loc.id,send});
  useEffect(()=>{
    const back=()=>{
      if(placement.submitting||busy)return true;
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
  },[workspace,placement.submitting,busy]);
  const openLocation = (id: string) => {
    if(interaction.navigationLocked)return;
    resetPlacement();
    setViewId(id);
    dispatch({type:"reset"});
  };
  const find = (t: Token) => {
    if(interaction.navigationLocked)return;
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
      if(status!=="online"||(!master&&!canEditScene))return;
      if(collection==="locations"&&state){const reason=locationDeleteReason(state,obj.id);if(reason){setError(reason);return;}}
      if(!await confirm({title:collection==="locations"?"Удалить локацию?":collection==="tokens"?"Удалить токен?":"Удалить разметку?",message:collection==="locations"?"Локация и её разметка будут удалены.":"Объект будет удалён с карты.",accept:"Удалить",danger:true}))return;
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
  const locations = orderedLocations(state?.locations ?? []);
  const selected =
    selection.length === 1
      ? (state?.tokens.find((t) => t.id === selection[0].id) ??
        state?.marks.find((m) => m.id === selection[0].id) ??
        null)
      : null;
  return (
    <SurfaceEditorContext value={!!editor}><main
      data-mode={panel === "draw" ? "draw" : libraryOpen ? "library" : "view"}
      data-token-selected={!!selected && isToken(selected)}
      data-placement={tool.kind!=="view"&&panel!=="draw"}
      data-editing={!!editor}
      data-interaction-locked={interaction.navigationLocked}
      data-ui-size={uiSize}
      className={
        "workspace " +
        (!master ? "player-workspace" : "")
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
          tool={!interaction.mutations ? { kind: "view" } : tool}
          readonly={placement.submitting||busy||!!editor&&editor.kind!=="location"}
          onTap={tap}
          onDraw={async (m) => {
            if(interaction.mutations)await send({ type: "mark.create", ...m, locationImage:loc.image });
          }}
          onErase={(locationId, marks) => {if(interaction.mutations)void send({type:"mark.erase",locationId,marks});}}
          onLive={sendLive}
          realtime={realtime&&interaction.mutations&&(tool.kind==="view"||panel==="draw")}
          liveEvents={liveEvents}
          onSelect={(objs, point) => {
            if (!interaction.canSelect) return;
            if (objs[0]?.id !== selection[0]?.id) setTokenAnchor(null);
            setSelection(objs);
            if(objs.length)setSelectionAnchor(point);
          }}
          onError={setError}
        />
      ) : (
        <EmptyMap master={master} status={status} busy={busy} uploadLocation={f=>void uploadLocation(f)}/>
      )}
      <>
          <WorkspaceHeader playerMode={playerMode} navigationLocked={interaction.navigationLocked} blockSceneChange={!interaction.canChangeScene} state={state} loc={loc} master={master} status={status} pending={pending} busy={busy} panel={panel} canEditScene={canEditScene} tokenCount={dockTokens.length} setPanel={setPanel} cancelPlacement={cancelPlacement} clearSelection={()=>setSelection([])} onHome={()=>navigate("")} activate={id=>void send({type:"scene.activate",locationId:id})}/>
          {auth.role==="player"&&panel==="claim"&&<PlayerTokenClaim auth={auth} options={claimableTokens} online={status==="online"} busy={busy||!!pending} onClose={()=>{claimPrompted.current=true;setPanel("");}} onClaim={id=>void run(async()=>{if(await send({type:"token.claim",id}))setPanel("");})}/>}
          {master&&<QuickDock extrasOpen={panel==="game"} onExtras={()=>{cancelPlacement();setSelection([]);setPanel(panel==="game"?"":"game");}} disabled={interaction.navigationLocked} auth={auth} section={quickDock} locations={locations} tokens={dockTokens}
            currentId={loc?.id} activeSceneId={state?.activeSceneId} selectedTokenId={selected&&isToken(selected)?selected.id:undefined}
            onSection={section=>{cancelPlacement();setPanel("");setSelection([]);setQuickDock(section);}}
            onManage={section=>{cancelPlacement();if(section==="tokens"&&selected&&isToken(selected))setLibraryTokenId(selected.id);setPanel(section);}}
            onLocation={l=>{cancelPlacement();openLocation(l.id);}}
            onToken={t=>{cancelPlacement();setLibraryTokenId(t.id);if(selected?.id===t.id){setSelection([]);return;}if(t.locationId&&state?.locations.some(l=>l.id===t.locationId))find(t);setSelection([t]);setSelectionAnchor(null);}}/>}
          {!master&&<PlayerTokenDock disabled={interaction.navigationLocked} auth={auth} tokens={dockTokens} claimCount={claimableTokens.length} claimOpen={panel==="claim"} selectedId={selected?.id} onClaim={()=>{claimPrompted.current=true;setPanel(panel==="claim"?"":"claim");}} onToken={t=>{cancelPlacement();if(selected?.id===t.id){setSelection([]);return;}find(t);setSelection([t]);setSelectionAnchor(null);}}/>}
          {interaction.showTools&&<MapTools key={auth.gameId+":"+auth.participantId} panel={panel} tool={tool} color={color} width={width} palette={palette} locked={interaction.navigationLocked} enabled={interaction.mutations} undo={!!loc&&!!state?.history?.[loc.id]?.undo} redo={!!loc&&!!state?.history?.[loc.id]?.redo} setPanel={setPanel} setTool={setTool} setColor={setColor} setWidth={setWidth} cancelPlacement={cancelPlacement} clearSelection={()=>setSelection([])} onUndo={()=>{if(loc&&interaction.mutations)void run(async()=>send({type:"undo",locationId:loc.id}));}} onRedo={()=>{if(loc&&interaction.mutations)void run(async()=>send({type:"redo",locationId:loc.id}));}}/>}
          <GamePanels auth={auth} onLocate={find} onAssign={(t,owner)=>send({type:"token.assign",id:t.id,owner})} panel={panel} state={state} master={master} status={status} pending={pending} busy={busy} hasLocation={!!loc} appearance={appearance} access={access} setPanel={setPanel} setError={setError} onFit={()=>{if(loc)onCamera(initialCamera(loc));}} onExit={()=>navigate("")}/>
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
            send={send} run={run} liveEvents={liveEvents} screenLink={links("screen")} ensureLink={rotate=>ensureLinks("screen",rotate)} revokeScreens={revokeScreens} revokeScreen={id=>access.revokeParticipant(id,"screen","Экран "+id.slice(0,6))} copy={copy} setError={setError} onClose={()=>setPanel("")}/>}
          {!editor && selection.length > 0 && <ObjectContext selection={selection} auth={auth} state={state}
            currentId={loc?.id} online={interaction.mutations} anchor={selectionAnchor} tokenAnchor={tokenAnchor}
            onClose={()=>setSelection([])} onSelect={obj=>setSelection([obj])} onLocate={find}
            onEdit={obj=>setEditor({kind:isToken(obj)?"token":obj.kind==="note"?"note":"mark",obj})}
            onMove={obj=>setTool(isToken(obj)?{kind:"move",token:obj}:{kind:"markMove",mark:obj})}
            onTransfer={openTransfer}
            onAssign={(token,owner)=>send({type:"token.assign",id:token.id,owner})}
            onRecovery={createRecovery}
            onRemove={obj=>void remove(obj,isToken(obj)?"tokens":"marks")}/>}
          {editor&&(master||canEditScene)&&<ObjectEditor key={editor.kind+":"+(editor.obj?.id??"new")} editor={editor} auth={auth} state={state} master={master} online={status==="online"} busy={busy} defaultColor={palette[(state?.tokens.length??0)%palette.length]} color={color} previewTokenSize={previewTokenSize} setPreviewTokenSize={setPreviewTokenSize} onClose={()=>setEditor(null)} onSubmit={saveEditor} remove={remove}/>}
      </>
      {error?<FeedbackToast message={error} kind="error" onClose={()=>setError("")}/>:notice?<FeedbackToast message={notice.text} onClose={dismiss}/>:null}
      {status !== "online" && (
        <div className="offline-banner" role="status">
          {status==="connecting"?"Восстанавливаем соединение. Изменения временно недоступны…":"Нет соединения. Изменения недоступны. Подключаемся автоматически…"}
        </div>
      )}
    </main></SurfaceEditorContext>
  );
}
