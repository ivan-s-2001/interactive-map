import type { Camera, Location } from "../../shared/model";
export type Point = { x: number; y: number };
export type Viewport = { width: number; height: number };
export function fit(l: Pick<Location, "width" | "height">, v: Viewport) {
  return Math.min(v.width / l.width, v.height / l.height) * 0.92;
}
export function toWorld(p: Point, c: Camera, l: Location, v: Viewport): Point {
  const s = fit(l, v) * c.zoom;
  return {
    x: (p.x - v.width / 2) / s + c.x,
    y: (p.y - v.height / 2) / s + c.y,
  };
}
export function toScreen(p: Point, c: Camera, l: Location, v: Viewport): Point {
  const s = fit(l, v) * c.zoom;
  return {
    x: (p.x - c.x) * s + v.width / 2,
    y: (p.y - c.y) * s + v.height / 2,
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
    zoom = Math.max(0.05, Math.min(100, c.zoom * factor)),
    s = fit(l, v) * zoom;
  return {
    x: w.x - (p.x - v.width / 2) / s,
    y: w.y - (p.y - v.height / 2) / s,
    zoom,
  };
}
export const initialCamera = (l: Location): Camera => ({
  x: l.width / 2,
  y: l.height / 2,
  zoom: 1,
});
export function initialDeviceCamera(l: Location, v: Viewport): Camera {
  const mobile = v.width <= 600 || (v.height <= 500 && v.width <= 1000);
  const camera = initialCamera(l);
  if (mobile) camera.zoom = Math.max(v.width / l.width, v.height / l.height) / fit(l, v);
  return camera;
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
  return out.slice(0, 8192);
}
