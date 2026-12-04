import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { visibleBounds, intersects, tokenVisible, markBounds } from "./bounds";
import { Stage, Layer, Image as KImage, Rect, Group, Circle, Text } from "react-konva";
import { markHit, eraseHits } from "./markHit";
import { newMarkWorldWidth } from "../../shared/model";
import type {
  Auth,
  Camera,
  Location,
  Mark,
  Token,
  DrawingKind,
  LiveInput,
  LiveEvent,
} from "../../shared/model";
import {
  fit,
  constrainCamera,
  initialCamera,
  simplify,
  toWorld,
  zoomAt,
  type Point,
} from "./camera";
import { useImage, useImageResource } from "./useImage";
import type { TokenAnchor } from "../ui/tokenContextLayout";
import { tokenVisualRadius, tokenHits } from "./tokenSize";
import { MarkShape, TokenShape } from "./shapes";
import { Gestures, type GestureAction } from "./gestures";
import {canDragToken,grabOffset,dragPosition} from "./tokenDrag";
export type Tool =
  | { kind: "view" }
  | { kind: "move"; token: Token }
  | { kind: "groupMove"; tokens: Token[]; locationId: string; positions?: { id: string; positionVersion: number; x: number; y: number }[] }
  | { kind: "markMove"; mark: Mark }
  | { kind: "note" }
  | { kind: "erase" }
  | { kind: DrawingKind; color: string; width: number };
export function Thumbnail({ url, auth }: { url: string; auth: Auth }) {
  const image = useImage(url, auth);
  return image ? (
    <img src={image.src} alt="" />
  ) : (
    <span className="thumb-placeholder" />
  );
}
export function MapCanvas({
  auth,
  location,
  tokens,
  previewTokens = [],
  marks,
  camera,
  onCamera,
  tool,
  onTap,
  onDraw,
  onErase,
  onLive,
  liveEvents = [],
  realtime = false,
  onSelect,
  onError,
  readonly = false,
  selectedTokenId,
  onTokenAnchor,
  onTokenMove,
  canMoveTokens=false,
}: {
  auth: Auth;
  location: Location;
  tokens: Token[];
  previewTokens?: Token[];
  marks: Mark[];
  camera?: Camera;
  onCamera: (c: Camera) => void;
  tool: Tool;
  onTap: (p: Point) => void;
  onDraw: (m: Omit<Mark, "id" | "owner" | "version">) => void;
  onErase: (locationId: string, marks: {id:string;version:number}[]) => void;
  onLive: (event:LiveInput)=>boolean;
  liveEvents?: Exclude<LiveEvent,{type:"live.clear"}>[];
  realtime?:boolean;
  onSelect: (objects: (Token | Mark)[], p: Point) => void;
  onError: (s: string) => void;
  readonly?: boolean;
  selectedTokenId?: string;
  onTokenAnchor?: (anchor: TokenAnchor | null) => void;
  onTokenMove?: (token:Token,point:Point)=>Promise<boolean>;
  canMoveTokens?:boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ width: 1, height: 1 }),
    [draft, setDraft] = useState<Mark | null>(null),
    [erased, setErased] = useState<string[]>([]),
    [localPing,setLocalPing]=useState<{x:number;y:number}|null>(null),
    [dragPreview,setDragPreview]=useState<Token|null>(null);
  const grabbed=useRef<{token:Token;offset:Point;pointerId:number}|null>(null);
  const dropPending=useRef(false);
  const clearDrag=()=>{grabbed.current=null;setDragPreview(null);};
  // A spectator keeps the broadcast framing; personal cameras obey local limits.
  const c = readonly ? (camera ?? initialCamera(location)) : constrainCamera(camera ?? initialCamera(location), location, size),
    imageResource = useImageResource(location.image, auth, onError),
    image = imageResource.image,
    scale = fit(location, size) * c.zoom;
  const bounds = useMemo(()=>visibleBounds(c,size,scale),[c.x,c.y,size.width,size.height,scale]);
  const visibleTokens = useMemo(()=>tokens.filter(t=>t.id===selectedTokenId||tokenVisible(t,location,scale,bounds)),[tokens,location,scale,bounds,selectedTokenId]);
  const visibleMarks = useMemo(()=>marks.filter(m=>intersects(markBounds(m,scale),bounds)),[marks,scale,bounds]);
  const gestures = useRef(new Gestures()),
    stroke = useRef<number[]>([]);
  const erasingMarks = useRef(new Map<string, {id:string;version:number}>());
  const erasePoint = useRef<Point | null>(null);
  const lastLive=useRef(0),hasLiveStroke=useRef(false);
  const press=useRef<{point:Point;timer:ReturnType<typeof setTimeout>}|null>(null);
  const pingTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const cancelPress=()=>{if(press.current)clearTimeout(press.current.timer);press.current=null;};
  const clearLive=()=>{if(hasLiveStroke.current)onLive({type:"live.clear",locationId:location.id});hasLiveStroke.current=false;lastLive.current=0;};
  useEffect(()=>()=>{cancelPress();clearLive();clearTimeout(pingTimer.current);},[location.id,onLive]);
  useEffect(()=>{if(!realtime){hasLiveStroke.current=false;cancelPress();setLocalPing(null);}},[realtime]);
  const clearErase = () => {
    erasingMarks.current.clear(); erasePoint.current = null; setErased([]);
  };
  const view = useRef({ c, scale, size, tool, location });
  view.current = { c, scale, size, tool, location };
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      setSize({ width: e.contentRect.width, height: e.contentRect.height }),
    );
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    gestures.current.reset();
    stroke.current = [];
    setDraft(null);
    clearErase();
    cancelPress();clearLive();clearDrag();
  }, [location.id, tool.kind]);
  useEffect(()=>{
    if(!canMoveTokens||readonly){if(grabbed.current){gestures.current.reset();cancelPress();clearDrag();}}
  },[canMoveTokens,readonly]);
  useEffect(()=>{
    const g=grabbed.current;
    if(g&&!tokens.some(t=>t.id===g.token.id&&(t.positionVersion??0)===(g.token.positionVersion??0)&&canDragToken(t,auth,location.id))){
      gestures.current.reset();cancelPress();clearDrag();
    }
  },[tokens,auth,location.id]);
  useEffect(() => {
    const el = host.current!;
    const wheel = (e: WheelEvent) => {
      if (readonly) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(),
        v = view.current;
      onCamera(
        zoomAt(
          v.c,
          { x: e.clientX - r.left, y: e.clientY - r.top },
          Math.exp(-e.deltaY * 0.002),
          v.location,
          v.size,
        ),
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    const prevent = (e: Event) => e.preventDefault();
    el.addEventListener("gesturestart", prevent);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", prevent);
    };
  }, [onCamera, readonly]);
  const selectedToken = tokens.find((t) => t.id === selectedTokenId);
  useLayoutEffect(() => {
    if (!selectedToken || !size.width || !size.height) {
      onTokenAnchor?.(null);
      return;
    }
     const rect = host.current!.getBoundingClientRect();
    onTokenAnchor?.({
      x: rect.left + (selectedToken.x - c.x) * scale + size.width / 2,
      y: rect.top + (selectedToken.y - c.y) * scale + size.height / 2,
      radius: tokenVisualRadius(selectedToken, location, scale) + 5,
      scale, cameraX: c.x, cameraY: c.y, cameraZoom: c.zoom,
    });
  }, [selectedTokenId, selectedToken?.x, selectedToken?.y, selectedToken?.sizeMultiplier,
      location.tokenSize, location.tokenScale, selectedToken?.size, c.x, c.y, scale, size.width, size.height]);
  const coords = (e: React.PointerEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const world = (p: Point) => {const v=view.current;return toWorld(p,v.c,v.location,v.size);};
  const drawPoint = (p:Point) => {
    const w=world(p);
    return {x:Math.min(location.width,Math.max(0,w.x)),y:Math.min(location.height,Math.max(0,w.y))};
  };
  const pingAt=(p:Point)=>{
    if(!realtime||readonly||tool.kind!=="view")return;
    const w=world(p);
    if(w.x<0||w.y<0||w.x>location.width||w.y>location.height)return;
    if(tokenHits(tokens,location,scale,w).length||marks.some(m=>markHit(m,w,scale)))return;
    if(onLive({type:"live.ping",locationId:location.id,x:w.x,y:w.y})){
      setLocalPing(w);clearTimeout(pingTimer.current);pingTimer.current=setTimeout(()=>setLocalPing(null),4000);
      gestures.current.reset();
    }
  };
  const drawing =
    tool.kind !== "view" &&
    tool.kind !== "move" &&
    tool.kind !== "groupMove" &&
    tool.kind !== "note" &&
    tool.kind !== "erase" &&
    tool.kind !== "markMove";
  const erasing = tool.kind === "erase";
  const collectErase = (p: Point) => {
    const w=world(p);
    for(const mark of eraseHits(marks,erasePoint.current ?? w,w,scale,auth.participantId,auth.role==="master")) {
      if(erasingMarks.current.size>=100) break;
      if(!erasingMarks.current.has(mark.id)) erasingMarks.current.set(mark.id,{id:mark.id,version:mark.version});
    }
    erasePoint.current=w;
    setErased([...erasingMarks.current.keys()]);
  };
  const apply = (actions: GestureAction[]) => {
    for (const action of actions) {
      if (action.type === "cancel") {
        stroke.current = [];
        setDraft(null);
        clearErase();
        clearLive();cancelPress();clearDrag();
      } else if(action.type==="drag"||action.type==="drop"){
        const g=grabbed.current;
        if(!g||!canMoveTokens||!onTokenMove){clearDrag();continue;}
        const point=dragPosition(world(action.point),g.offset,location);
        const preview={...g.token,...point};
        if(action.type==="drag")setDragPreview(preview);
        else {
          grabbed.current=null;
          if(point.x===g.token.x&&point.y===g.token.y){setDragPreview(null);continue;}
          dropPending.current=true;setDragPreview(preview);
          void onTokenMove(g.token,point).finally(()=>{dropPending.current=false;setDragPreview(null);});
        }
      } else if (erasing && action.type === "begin") {
        clearErase(); collectErase(action.point);
      } else if (erasing && action.type === "draw") {
        collectErase(action.point);
      } else if (erasing && action.type === "commit") {
        const items=[...erasingMarks.current.values()];
        clearErase();
        if(items.length) onErase(location.id,items);
      } else if (action.type === "begin") {
        const w = drawPoint(action.point);
        stroke.current = [w.x, w.y];
      } else if (action.type === "draw" && drawing) {
        const w = drawPoint(action.point);
        if (tool.kind === "free") {
          stroke.current.push(w.x, w.y);
          if (stroke.current.length > 8192)
            stroke.current = stroke.current.filter(
              (_, i) => Math.floor(i / 2) % 2 === 0,
            );
        } else stroke.current = [...stroke.current.slice(0, 2), w.x, w.y];
        setDraft({
          id: "draft",
          owner: auth.participantId,
          version: 0,
          locationId: location.id,
          kind: tool.kind as DrawingKind,
          points: [...stroke.current],
          color: (tool as any).color,
          width: (tool as any).width,
          worldWidth: newMarkWorldWidth(location,(tool as any).width),
        });
        if(realtime && Date.now()-lastLive.current>=80 && "width" in tool){
          const points=stroke.current;
          const count=points.length/2;
          const sampled=count<=512?points:Array.from({length:512},(_,i)=>{
            const index=Math.round(i*(count-1)/511)*2;return [points[index],points[index+1]];
          }).flat();
          if(onLive({type:"live.stroke",locationId:location.id,kind:tool.kind,points:sampled,color:tool.color,width:tool.width})){
            lastLive.current=Date.now();hasLiveStroke.current=true;
          }
        }
      } else if (action.type === "commit" && drawing) {
        clearLive();
        if (stroke.current.length >= 4)
          onDraw({
            locationId: location.id,
            kind: tool.kind as DrawingKind,
            points: simplify(stroke.current, 1.3 / scale),
            color: (tool as any).color,
            width: (tool as any).width,
          });
        stroke.current = [];
        setDraft(null);
      } else if (action.type === "pan")
        onCamera(constrainCamera({
          ...c,
          x: c.x - action.dx / scale,
          y: c.y - action.dy / scale,
        }, location, size));
      else if (action.type === "pinch") {
        const n = zoomAt(c, action.anchor, action.factor, location, size),
          s = fit(location, size) * n.zoom;
        onCamera(constrainCamera({
          ...n,
          x: n.x - (action.target.x - action.anchor.x) / s,
          y: n.y - (action.target.y - action.anchor.y) / s,
        }, location, size));
      } else if (action.type === "tap") selectAt(action.point);
    }
  };
  const down = (e: React.PointerEvent) => {
    if (readonly || e.button !== 0) return;
    host.current!.setPointerCapture(e.pointerId);
    const p=coords(e);
    cancelPress();
    let immediate=false;
    if(tool.kind==="view"&&gestures.current.pointers.size===0&&!dropPending.current){
      const hits=tokenHits(tokens,location,scale,world(p));
      const hit=hits.length===1?hits[0]:hits.find(t=>t.id===selectedTokenId);
      if(hit&&canMoveTokens&&onTokenMove&&canDragToken(hit,auth,location.id)){
        grabbed.current={token:hit,offset:grabOffset(world(p),hit),pointerId:e.pointerId};
        immediate=e.pointerType==="mouse";
        if(!immediate){
          const id=e.pointerId;
          press.current={point:p,timer:setTimeout(()=>{
            press.current=null;
            if(grabbed.current?.pointerId===id&&gestures.current.armDrag(id))setDragPreview(grabbed.current.token);
          },450)};
        }
      }else if(!hits.length&&realtime&&e.pointerType!=="mouse"){
        press.current={point:p,timer:setTimeout(()=>{press.current=null;pingAt(p);},550)};
      }
    }
    apply(gestures.current.down(e.pointerId,p,drawing||erasing,erasing,immediate));
  };
  const move = (e: React.PointerEvent) => {
    const p=coords(e);
    if(press.current && Math.hypot(p.x-press.current.point.x,p.y-press.current.point.y)>6){cancelPress();if(grabbed.current)clearDrag();}
    apply(gestures.current.move(e.pointerId,p));
  };
  const up = (e: React.PointerEvent) => {
    cancelPress();
    apply(gestures.current.up(e.pointerId,coords(e)));
    if(grabbed.current?.pointerId===e.pointerId)clearDrag();
  };
  const selectAt = (p: Point) => {
    const w = world(p);
    if (tool.kind !== "view") {
      if (
        w.x >= 0 &&
        w.y >= 0 &&
        w.x <= location.width &&
        w.y <= location.height
      )
        onTap(w);
      else onError("Выберите точку внутри изображения");
      return;
    }
    const hits: (Token | Mark)[] = tokenHits(tokens, location, scale, w);
    for (const mark of [...marks].reverse()) if(markHit(mark,w,scale)) hits.push(mark);
    onSelect(hits, p);
  };
  const cancel = () => {
    gestures.current.reset();
    stroke.current = [];
    setDraft(null);
    clearErase();clearLive();cancelPress();clearDrag();
  };
  return (
    <div
      ref={host}
      className={"map-canvas " + (tool.kind !== "view" ? "map-action" : "")+(dragPreview?" token-dragging":"")}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        if (gestures.current.pointers.has(e.pointerId)) cancel();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if(e.button===2){const r=host.current!.getBoundingClientRect();pingAt({x:e.clientX-r.left,y:e.clientY-r.top});}
      }}
    >
      <Stage width={size.width} height={size.height} listening={false}>
        <Layer
          x={size.width / 2 - c.x * scale}
          y={size.height / 2 - c.y * scale}
          scaleX={scale}
          scaleY={scale}
          listening={false}
        >
          <Rect
            width={location.width}
            height={location.height}
            fill="#23332e"
          />
          {image && (
            <KImage
              image={image}
              width={location.width}
              height={location.height}
            />
          )}
        </Layer>
        <Layer
          x={size.width / 2 - c.x * scale}
          y={size.height / 2 - c.y * scale}
          scaleX={scale}
          scaleY={scale}
          listening={false}
        >
          {visibleMarks.map((m) => (
            <Group key={m.id} opacity={erased.includes(m.id)?0.25:1}>
              <MarkShape mark={m} scale={scale} />
            </Group>
          ))}
          {liveEvents.filter(event=>event.locationId===location.id && event.type==="live.stroke").map(event=>event.type==="live.stroke" &&
            <Group key={event.id} opacity={0.65}><MarkShape mark={event.mark} scale={scale}/></Group>)}
          {draft && <MarkShape mark={draft} scale={scale} />}
          {[
            ...visibleTokens.map(t=>dragPreview?.id===t.id?dragPreview:t),
            ...previewTokens.map((t, i) => ({
              ...t,
              ...toWorld(
                {
                  x: (size.width * (i + 1)) / (previewTokens.length + 1),
                  y: size.height * 0.45,
                },
                c,
                location,
                size,
              ),
            })),
          ].map((t) => (
            <TokenShape
              key={t.id}
              token={t}
              animate={!t.id.startsWith("preview-")&&t.id!==dragPreview?.id}
              selected={t.id === selectedTokenId||t.id===dragPreview?.id}
              location={location}
              scale={scale}
              auth={auth}
            />
          ))}
          {!readonly && tool.kind === "groupMove" && tool.locationId === location.id &&
            tool.positions?.map(p => {
              const t = tool.tokens.find(t => t.id === p.id)!;
              return <TokenShape key={"placement-" + p.id} token={{ ...t, x: p.x, y: p.y }}
                location={location} scale={scale} auth={auth} animate={false} ghost />;
            })}
          {[
            ...liveEvents.filter(event=>event.locationId===location.id && event.type==="live.ping").map(event=>event.type==="live.ping"?event:null).filter(e=>e!==null),
            ...(localPing?[{...localPing,id:"local",color:"#ffd45b",name:"Вы"}]:[])
          ].map(p=><Group key={p.id} x={p.x} y={p.y} scaleX={1/scale} scaleY={1/scale}>
            <Circle radius={24} stroke="#fff" strokeWidth={2} opacity={0.9}/>
            <Circle radius={17} stroke={p.color} strokeWidth={4}/>
            <Circle radius={4} fill={p.color} stroke="#fff" strokeWidth={1}/>
            <Text x={-70} y={29} width={140} align="center" text={p.name} fontSize={13} fontStyle="bold" fill="#fff" stroke="#172422" strokeWidth={0.5} />
          </Group>)}
        </Layer>
      </Stage>
      {!image && (
        <div className="canvas-loading" role="status">
          {imageResource.status==="error"?<div className="map-image-error">
            <span>Не удалось загрузить карту</span>
            <button type="button" className="button" onClick={imageResource.retry}
              onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}>Повторить</button>
          </div>:"Загрузка карты…"}
        </div>
      )}
    </div>
  );
}
