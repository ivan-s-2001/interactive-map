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
