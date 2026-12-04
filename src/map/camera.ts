import type { Camera, Location } from "../../shared/model";
import {Math2} from "../vendor/owlbear-sdk/src/math/Math2";
import {MathM} from "../vendor/owlbear-sdk/src/math/MathM";
export type Point = { x: number; y: number };
export type Viewport = { width: number; height: number };
export function fit(l: Pick<Location, "width" | "height">, v: Viewport) {
  return Math.min(Math.max(1, v.width) / l.width, Math.max(1, v.height) / l.height) * 0.92;
}
export function toWorld(p: Point, c: Camera, l: Location, v: Viewport): Point {
  const s = fit(l, v) * c.zoom;
  return Math2.add(Math2.divide(Math2.subtract(p,{x:v.width/2,y:v.height/2}),s),c);
}
export function toScreen(p: Point, c: Camera, l: Location, v: Viewport): Point {
  const s = fit(l, v) * c.zoom;
  return Math2.add(Math2.multiply(Math2.subtract(p,c),s),{x:v.width/2,y:v.height/2});
}
/** Use the upstream SDK matrix composition for the actual Konva layer. */
export function cameraLayerTransform(c:Camera,v:Viewport,scale:number){
  const origin=MathM.fromPosition({x:v.width/2,y:v.height/2});
  const zoom=MathM.fromScale({x:scale,y:scale});
  const center=MathM.fromPosition({x:-c.x,y:-c.y});
  const matrix=MathM.multiply(MathM.multiply(origin,zoom),center);
  return {x:matrix[2],y:matrix[5],scaleX:matrix[0],scaleY:matrix[4]};
}
/** Match the server's bounded preview, not the size of the original file alone. */
export function previewScale(l: Pick<Location, "width" | "height">) {
  return Math.min(1, 8192 / l.width, 8192 / l.height, Math.sqrt(16_000_000 / (l.width * l.height)));
}
export function cameraZoomLimits(l: Location, v: Viewport) {
  // At most three CSS pixels per decoded image pixel. Always allow a full-map view.
  return { min: 0.85, max: Math.max(1, Math.min(100, 3 * previewScale(l) / fit(l, v))) };
}
export function constrainCamera(c: Camera, l: Location, v: Viewport): Camera {
  const limits = cameraZoomLimits(l, v);
  const clamp = (n: number, min: number, max: number, fallback: number) =>
    Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  return {
    x: clamp(c.x, 0, l.width, l.width / 2),
    y: clamp(c.y, 0, l.height, l.height / 2),
    zoom: clamp(c.zoom, limits.min, limits.max, 1),
  };
}
export function zoomAt(
  c: Camera,
  p: Point,
  factor: number,
  l: Location,
  v: Viewport,
): Camera {
  const w = toWorld(p, c, l, v),
    limits = cameraZoomLimits(l, v),
    zoom = Math.max(limits.min, Math.min(limits.max, c.zoom * factor)),
    s = fit(l, v) * zoom;
  return constrainCamera({
    x: w.x - (p.x - v.width / 2) / s,
    y: w.y - (p.y - v.height / 2) / s,
    zoom,
  }, l, v);
}
export const initialCamera = (l: Location): Camera => ({
  x: l.width / 2,
  y: l.height / 2,
  zoom: 1,
});
export function initialDeviceCamera(l: Location, v: Viewport): Camera {
  return constrainCamera(initialCamera(l), l, v);
}
export function simplify(points: number[], tolerance: number) {
  if (points.length <= 4) return points;
  let out = points.slice(0, 2);
  for (let i = 2; i < points.length - 2; i += 2) {
    if (
      Math.hypot(points[i] - out.at(-2)!, points[i + 1] - out.at(-1)!) >=
      tolerance
    )
      out.push(points[i], points[i + 1]);
  }
  out.push(...points.slice(-2));
  if (out.length <= 8192) return out;
  // Decimate across the whole stroke, keeping both endpoints.
  const count = out.length / 2;
  const sampled: number[] = [];
  for (let i = 0; i < 4096; i++) {
    const index = Math.round(i * (count - 1) / 4095) * 2;
    sampled.push(out[index], out[index + 1]);
  }
  return sampled;
}
