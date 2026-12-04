import type { Viewport } from "./surfaceLayout";
export type TokenAnchor = { x: number; y: number; radius: number; scale: number; cameraX?: number; cameraY?: number; cameraZoom?: number };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

// Place the token and its card as a pair. Unlike a generic menu, clamping the
// card alone is insufficient: it could hide the object it describes.
export function tokenContextLayout(v: Viewport, contentHeight: number, a: TokenAnchor) {
  const gap = 12, leftEdge = v.x + gap, topEdge = v.y + gap;
  const rightEdge = v.x + v.width - gap, bottomEdge = v.y + v.height - gap;
  const width = Math.min(280, v.width - 2 * gap);
  const r = Math.max(12, Math.min(a.radius + 4, (v.width - 3 * gap) / 2, (v.height - 3 * gap - 100) / 2));
  const horizontal = v.width >= width + 2 * r + 3 * gap;
  const maxHeight = horizontal ? v.height - 2 * gap : v.height - 3 * gap - 2 * r;
  const h = Math.min(contentHeight || 220, maxHeight);
  let x = clamp(a.x, leftEdge + r, rightEdge - r);
  let y = clamp(a.y, topEdge + r, bottomEdge - r);
  let left: number, top: number, side: "left" | "right" | "top" | "bottom";
  if (horizontal) {
    const rightX = clamp(a.x, leftEdge + r, rightEdge - width - gap - r);
    const leftX = clamp(a.x, leftEdge + width + gap + r, rightEdge - r);
    side = Math.abs(rightX - a.x) <= Math.abs(leftX - a.x) ? "right" : "left";
    x = side === "right" ? rightX : leftX;
    left = side === "right" ? x + r + gap : x - r - gap - width;
    top = clamp(y - h / 2, topEdge, bottomEdge - h);
  } else {
    const bottomY = clamp(a.y, topEdge + r, bottomEdge - h - gap - r);
    const topY = clamp(a.y, topEdge + h + gap + r, bottomEdge - r);
    side = Math.abs(bottomY - a.y) <= Math.abs(topY - a.y) ? "bottom" : "top";
    y = side === "bottom" ? bottomY : topY;
    left = clamp(x - width / 2, leftEdge, rightEdge - width);
    top = side === "bottom" ? y + r + gap : y - r - gap - h;
  }
  return { left, top, width, maxHeight, sheet: false, side,
    moveX: x - a.x, moveY: y - a.y, tokenX: x, tokenY: y, tokenRadius: r };
}
