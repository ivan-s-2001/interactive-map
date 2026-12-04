import { surfaceLayout, type Viewport } from "./surfaceLayout";
export type TokenAnchor = { x: number; y: number; radius: number; scale: number; cameraX?: number; cameraY?: number; cameraZoom?: number };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
type Side = "left" | "right" | "top" | "bottom";

/** Keep the camera and token fixed. Prefer a non-overlapping card, otherwise use the normal adaptive panel. */
export function tokenContextLayout(v: Viewport, contentHeight: number, a: TokenAnchor) {
  const gap = 12, x1 = v.x + gap, y1 = v.y + gap;
  const x2 = v.x + v.width - gap, y2 = v.y + v.height - gap;
  const width = Math.min(280, v.width - 2 * gap);
  const radius = Math.max(0, a.radius);
  const desired = Math.min(contentHeight || 220, y2 - y1);
  const candidates: { left: number; top: number; width: number; maxHeight: number; sheet: boolean; side: Side }[] = [];
  if (a.x + radius + gap + width <= x2)
    candidates.push({ left: Math.max(x1, a.x + radius + gap), top: clamp(a.y - desired / 2, y1, y2 - desired), width, maxHeight: y2 - y1, sheet: false, side: "right" });
  if (a.x - radius - gap - width >= x1)
    candidates.push({ left: Math.min(x2 - width, a.x - radius - gap - width), top: clamp(a.y - desired / 2, y1, y2 - desired), width, maxHeight: y2 - y1, sheet: false, side: "left" });
  const bottomTop = Math.max(y1, a.y + radius + gap);
  if (y2 - bottomTop >= Math.min(desired, 144))
    candidates.push({ left: clamp(a.x - width / 2, x1, x2 - width), top: bottomTop, width, maxHeight: y2 - bottomTop, sheet: false, side: "bottom" });
  const topBottom = Math.min(y2, a.y - radius - gap);
  if (topBottom - y1 >= Math.min(desired, 144))
    candidates.push({ left: clamp(a.x - width / 2, x1, x2 - width), top: Math.max(y1, topBottom - desired), width, maxHeight: Math.min(desired, topBottom - y1), sheet: false, side: "top" });
  // Score by visible content before using a fallback; preserve declared preference on ties.
  candidates.sort((a,b) => Math.min(desired,b.maxHeight) - Math.min(desired,a.maxHeight));
  const result = candidates[0] ?? { ...surfaceLayout(v, contentHeight), side: "bottom" as const };
  return { ...result, fallback: !candidates.length, moveX: 0, moveY: 0,
    tokenX: a.x, tokenY: a.y, tokenRadius: radius };
}
