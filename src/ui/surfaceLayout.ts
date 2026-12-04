export type Viewport = {
  x: number;
  y: number;
  width: number;
  height: number;
  keyboard: boolean;
  portrait?: boolean;
};
export type Anchor = { x: number; y: number };
export function surfaceLayout(
  v: Viewport,
  height: number,
  anchor?: Anchor | null,
  preview = false,
  editor = false,
) {
  const gap = 12;
  const sheet = v.width <= 600 && (v.portrait ?? v.height >= v.width);
  const rail =
    !sheet && v.height <= 360 ? 124 : !sheet && v.height <= 600 ? 80 : 112;
  const width = Math.min(
    sheet ? 440 : 360,
    v.width - gap * 2 - (sheet ? 0 : rail),
  );
  const reserve = sheet && !v.keyboard && !editor ? 88 : gap;
  const maxHeight = Math.max(
    100,
    Math.min(
      v.height - reserve - gap,
      sheet ? v.height * (v.keyboard ? 0.7 : preview ? 0.36 : 0.4) : v.height - 24,
    ),
  );
  const h = Math.min(height || maxHeight, maxHeight);
  let left = sheet ? v.x + (v.width - width) / 2 : v.x + v.width - rail - width;
  let top = sheet ? v.y + v.height - reserve - h : v.y + gap;
  if (anchor && !sheet) {
    left = anchor.x + 12;
    if (left + width > v.x + v.width - rail) left = anchor.x - width - 12;
    top = anchor.y + 12;
    if (top + h > v.y + v.height - gap) top = anchor.y - h - 12;
  }
  left = Math.max(v.x + gap, Math.min(left, v.x + v.width - width - gap));
  top = Math.max(v.y + gap, Math.min(top, v.y + v.height - h - gap));
  return { left, top, width, maxHeight, sheet };
}
