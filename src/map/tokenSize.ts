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
