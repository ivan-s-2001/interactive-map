import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Stage, Layer, Image as KImage, Rect } from "react-konva";
import type {
  Auth,
  Camera,
  Location,
  Mark,
  Token,
  DrawingKind,
} from "../../shared/model";
import {
  fit,
  initialCamera,
  simplify,
  toWorld,
  zoomAt,
  type Point,
} from "./camera";
import { useImage } from "./useImage";
import type { TokenAnchor } from "../ui/tokenContextLayout";
import { tokenRadius } from "./tokenSize";
import { MarkShape, TokenShape } from "./shapes";
import { Gestures, type GestureAction } from "./gestures";
export type Tool =
  | { kind: "view" }
  | { kind: "move"; token: Token }
  | { kind: "groupMove"; tokens: Token[]; locationId: string; positions?: { id: string; positionVersion: number; x: number; y: number }[] }
  | { kind: "markMove"; mark: Mark }
  | { kind: "note" }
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
  onSelect,
  onError,
  readonly = false,
  selectedTokenId,
  onTokenAnchor,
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
  onSelect: (objects: (Token | Mark)[], p: Point) => void;
  onError: (s: string) => void;
  readonly?: boolean;
  selectedTokenId?: string;
  onTokenAnchor?: (anchor: TokenAnchor | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ width: 1, height: 1 }),
    [draft, setDraft] = useState<Mark | null>(null);
  const c = camera ?? initialCamera(location),
    image = useImage(location.image, auth, onError),
    scale = fit(location, size) * c.zoom;
  const gestures = useRef(new Gestures()),
    stroke = useRef<number[]>([]);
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
  }, [location.id, tool.kind]);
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
    const radius = tokenRadius(selectedToken, location, scale) * scale;
    const limit = Math.min(60, size.width * 0.12, size.height * 0.12);
    if (radius > limit + 0.1 && limit > 0) {
      onCamera({ ...c, zoom: c.zoom * limit / radius });
      return;
    }
    const rect = host.current!.getBoundingClientRect();
    onTokenAnchor?.({
      x: rect.left + (selectedToken.x - c.x) * scale + size.width / 2,
      y: rect.top + (selectedToken.y - c.y) * scale + size.height / 2,
      radius: tokenRadius(selectedToken, location, scale) * scale,
      scale, cameraX: c.x, cameraY: c.y, cameraZoom: c.zoom,
    });
  }, [selectedTokenId, selectedToken?.x, selectedToken?.y, selectedToken?.sizeMultiplier,
      location.tokenSize, location.tokenScale, selectedToken?.size, c.x, c.y, scale, size.width, size.height]);
  const coords = (e: React.PointerEvent) => {
    const r = host.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const world = (p: Point) => toWorld(p, c, location, size);
  const drawing =
    tool.kind !== "view" &&
    tool.kind !== "move" &&
    tool.kind !== "groupMove" &&
    tool.kind !== "note" &&
    tool.kind !== "markMove";
  const apply = (actions: GestureAction[]) => {
    for (const action of actions) {
      if (action.type === "cancel") {
        stroke.current = [];
        setDraft(null);
      } else if (action.type === "begin") {
        const w = world(action.point);
        stroke.current = [w.x, w.y];
      } else if (action.type === "draw" && drawing) {
        const w = world(action.point);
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
        });
      } else if (action.type === "commit" && drawing) {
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
        onCamera({
          ...c,
          x: c.x - action.dx / scale,
          y: c.y - action.dy / scale,
        });
      else if (action.type === "pinch") {
        const n = zoomAt(c, action.anchor, action.factor, location, size),
          s = fit(location, size) * n.zoom;
        onCamera({
          ...n,
          x: n.x - (action.target.x - action.anchor.x) / s,
          y: n.y - (action.target.y - action.anchor.y) / s,
        });
      } else if (action.type === "tap") selectAt(action.point);
    }
  };
  const down = (e: React.PointerEvent) => {
    if (readonly || e.button !== 0) return;
    host.current!.setPointerCapture(e.pointerId);
    apply(gestures.current.down(e.pointerId, coords(e), drawing));
  };
  const move = (e: React.PointerEvent) =>
    apply(gestures.current.move(e.pointerId, coords(e)));
  const up = (e: React.PointerEvent) =>
    apply(gestures.current.up(e.pointerId, coords(e)));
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
    const hits: (Token | Mark)[] = tokens.filter(
      (t) =>
        Math.hypot(w.x - t.x, w.y - t.y) <=
        Math.max(tokenRadius(t, location, scale), 24 / scale),
    );
    // Geometric hit testing shared by all non-token objects.
    for (const m of [...marks].reverse()) {
      let hit = false;
      const pts = m.points,
        margin = 14 / scale;
      if (m.kind === "note") {
        const dx = (w.x - pts[0]) * scale,
          dy = (w.y - pts[1]) * scale;
        hit =
          Math.hypot(dx, dy) < 24 ||
          (dx >= 12 &&
            dx <= 12 + Math.min(290, (m.text?.length ?? 0) * 8 + 36) &&
            Math.abs(dy) <= 22);
      } else if (m.kind === "circle" || m.kind === "rect") {
        const x1 = Math.min(pts[0], pts[2]),
          x2 = Math.max(pts[0], pts[2]),
          y1 = Math.min(pts[1], pts[3]),
          y2 = Math.max(pts[1], pts[3]);
        if (m.kind === "rect")
          hit =
            w.x >= x1 - margin &&
            w.x <= x2 + margin &&
            w.y >= y1 - margin &&
            w.y <= y2 + margin &&
            Math.min(
              Math.abs(w.x - x1),
              Math.abs(w.x - x2),
              Math.abs(w.y - y1),
              Math.abs(w.y - y2),
            ) < margin;
        else {
          const rx = (x2 - x1) / 2,
            ry = (y2 - y1) / 2;
          hit =
            rx > 0 &&
            ry > 0 &&
            Math.abs(
              Math.hypot(
                (w.x - (x1 + x2) / 2) / rx,
                (w.y - (y1 + y2) / 2) / ry,
              ) - 1,
            ) <
              margin / Math.min(rx, ry);
        }
      } else
        for (let i = 2; i < pts.length; i += 2) {
          const ax = pts[i - 2],
            ay = pts[i - 1],
            dx = pts[i] - ax,
            dy = pts[i + 1] - ay,
            t = Math.max(
              0,
              Math.min(
                1,
                ((w.x - ax) * dx + (w.y - ay) * dy) / (dx * dx + dy * dy || 1),
              ),
            );
          if (Math.hypot(w.x - ax - t * dx, w.y - ay - t * dy) < margin)
            hit = true;
        }
      if (hit) hits.push(m);
    }
    onSelect(hits, p);
  };
  const cancel = () => {
    gestures.current.reset();
    stroke.current = [];
    setDraft(null);
  };
  return (
    <div
      ref={host}
      className={"map-canvas " + (tool.kind !== "view" ? "map-action" : "")}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        if (gestures.current.pointers.has(e.pointerId)) cancel();
      }}
      onContextMenu={(e) => e.preventDefault()}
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
          {marks.map((m) => (
            <MarkShape key={m.id} mark={m} scale={scale} />
          ))}
          {draft && <MarkShape mark={draft} scale={scale} />}
          {[
            ...tokens,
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
              animate={!t.id.startsWith("preview-")}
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
        </Layer>
      </Stage>
      {!image && (
        <div className="canvas-loading" role="status">
          Загрузка карты…
        </div>
      )}
    </div>
  );
}
