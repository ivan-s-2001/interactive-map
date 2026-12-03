import {
  Group,
  Circle,
  Rect,
  Text,
  Ellipse,
  Arrow,
  Line,
  Image as KImage,
} from "react-konva";
import type { Mark, Token, Auth } from "../../shared/model";
import { useImage } from "./useImage";
export function MarkShape({ mark, scale }: { mark: Mark; scale: number }) {
  const p = mark.points,
    [x, y] = p,
    dx = (p[2] ?? x) - x,
    dy = (p[3] ?? y) - y;
  const common = {
    stroke: mark.color,
    strokeWidth: mark.width,
    lineCap: "round" as const,
    lineJoin: "round" as const,
    listening: false,
    strokeScaleEnabled: false,
  };
  if (mark.kind === "note")
    return (
      <Group x={x} y={y} scaleX={1 / scale} scaleY={1 / scale}>
        <Circle radius={7} fill={mark.color} stroke="#fff" strokeWidth={2} />
        <Rect
          x={12}
          y={-18}
          width={Math.min(290, (mark.text?.length ?? 0) * 8 + 36)}
          height={36}
          fill="#172422"
          cornerRadius={9}
        />
        <Text
          x={22}
          y={-7}
          text={(mark.icon ? mark.icon + " " : "") + (mark.text ?? "")}
          fill="#fff"
          fontSize={15}
          width={Math.min(270, (mark.text?.length ?? 0) * 8 + 16)}
          ellipsis
          wrap="none"
        />
      </Group>
    );
  if (mark.kind === "circle")
    return (
      <Ellipse
        x={x + dx / 2}
        y={y + dy / 2}
        radiusX={Math.abs(dx / 2)}
        radiusY={Math.abs(dy / 2)}
        {...common}
      />
    );
  if (mark.kind === "rect")
    return (
      <Rect
        x={Math.min(x, x + dx)}
        y={Math.min(y, y + dy)}
        width={Math.abs(dx)}
        height={Math.abs(dy)}
        {...common}
      />
    );
  if (mark.kind === "arrow")
    return (
      <Arrow
        points={p}
        pointerLength={12 / scale}
        pointerWidth={10 / scale}
        fill={mark.color}
        {...common}
      />
    );
  return <Line points={p} {...common} />;
}
export function TokenShape({
  token,
  scale,
  auth,
}: {
  token: Token;
  scale: number;
  auth: Auth;
}) {
  const r = Math.max(token.size / 2, 22 / scale),
    img = useImage(token.image, auth);
  return (
    <Group x={token.x} y={token.y} listening={false}>
      <Circle
        radius={r + 2 / scale}
        fill="#172422"
        shadowColor="#000"
        shadowBlur={8}
        shadowOpacity={0.3}
      />
      <Circle
        radius={r}
        fill={token.color}
        stroke="#fff"
        strokeWidth={2.5 / scale}
      />
      {img ? (
        <Group
          clipFunc={(ctx) => {
            ctx.arc(0, 0, r - 2 / scale, 0, Math.PI * 2);
          }}
        >
          <KImage image={img} x={-r} y={-r} width={r * 2} height={r * 2} />
        </Group>
      ) : (
        <Text
          x={-r}
          y={-10 / scale}
          width={r * 2}
          align="center"
          text={token.name.charAt(0).toUpperCase()}
          fontSize={23 / scale}
          fontStyle="bold"
          fill="#fff"
        />
      )}
      <Rect
        x={-Math.max(28, token.name.length * 3.8) / scale}
        y={r + 5 / scale}
        width={Math.max(56, token.name.length * 7.6) / scale}
        height={23 / scale}
        fill="#172422"
        cornerRadius={6 / scale}
      />
      <Text
        text={token.name}
        y={r + 10 / scale}
        x={-100 / scale}
        width={200 / scale}
        align="center"
        fontSize={13 / scale}
        fill="#fff"
      />
    </Group>
  );
}
