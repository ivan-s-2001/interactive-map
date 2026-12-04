import type { Location, Token } from "../../shared/model";

export const tokenImageRadius = (radius: number, cameraScale: number) =>
  Math.max(0, radius - 2 / cameraScale);

export function tokenRadius(
  token: Token,
  location: Location,
  _cameraScale: number,
) {
  return (
    ((location.tokenSize ?? token.size * (location.tokenScale ?? 1)) *
      (token.sizeMultiplier ?? 1)) /
    2
  );
}

/** Preview and commit use the same positions, including near map edges. */
export function groupPlacement(tokens: Token[], location: Location, anchor: { x: number; y: number }) {
  if (!tokens.length) return [];
  const columns = Math.min(tokens.length, Math.ceil(Math.sqrt(tokens.length)));
  const rows = Math.ceil(tokens.length / columns);
  const diameter = Math.max(...tokens.map(t => tokenRadius(t, location, 1) * 2));
  const dx = Math.min(diameter * 1.25, location.width / columns);
  const dy = Math.min(diameter * 1.25, location.height / rows);
  const cx = Math.max(dx * columns / 2, Math.min(location.width - dx * columns / 2, anchor.x));
  const cy = Math.max(dy * rows / 2, Math.min(location.height - dy * rows / 2, anchor.y));
  return tokens.map((t, i) => {
    const row = Math.floor(i / columns), column = i % columns;
    const count = Math.min(columns, tokens.length - row * columns);
    return { id: t.id, positionVersion: t.positionVersion ?? 0,
      x: cx + (column - (count - 1) / 2) * dx,
      y: cy + (row - (rows - 1) / 2) * dy };
  });
}

/** A screen-space locator is used only when the spatial token becomes too small. */
export function tokenIndicatorRadius(token: Token, location: Location, scale: number) {
  return tokenRadius(token, location, scale) * scale < 8 ? 11 : 0;
}
export function tokenVisualRadius(token: Token, location: Location, scale: number) {
  return Math.max(tokenRadius(token, location, scale) * scale, tokenIndicatorRadius(token, location, scale));
}
/** Prefer visible circles, then a small nearest-candidate group in the touch target. */
export function tokenHits(tokens: Token[], location: Location, scale: number, p: { x: number; y: number }) {
  const candidates = tokens.map(token => ({
    token, distance: Math.hypot(p.x - token.x, p.y - token.y) * scale,
    radius: tokenVisualRadius(token, location, scale),
  }));
  const exact = candidates.filter(t => t.distance <= t.radius);
  if (exact.length) return exact.sort((a,b) => a.distance - b.distance).map(t => t.token);
  const near = candidates.filter(t => t.distance <= Math.max(24, t.radius)).sort((a,b) => a.distance - b.distance);
  return near.filter(t => t.distance <= near[0].distance + 6).map(t => t.token);
}

/** Logarithmic control: usable precision for small tokens without exposing world pixels. */
export function tokenSizeSlider(diameter: number) {
  return Math.min(100, Math.max(0, 100 * Math.log(Math.max(4, diameter) / 4) / Math.log(1000 / 4)));
}
export function diameterFromSlider(value: number) {
  return Math.max(4, Math.min(1000, 4 * (1000 / 4) ** (Math.max(0, Math.min(100, value)) / 100)));
}
