import { memo, useLayoutEffect, useRef } from "react";
import Konva from "konva";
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
import { markScreenWidth } from "../../shared/model";
import { noteWidth } from "./markHit";
import { tokenRadius, tokenImageRadius, tokenIndicatorRadius, tokenVisualRadius } from "./tokenSize";
export const MarkShape=memo(function MarkShape({ mark, scale }: { mark: Mark; scale: number }) {
  const p = mark.points,
    [x, y] = p,
    dx = (p[2] ?? x) - x,
    dy = (p[3] ?? y) - y;
  const common = {
    stroke: mark.color,
    strokeWidth: markScreenWidth(mark,scale),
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
          width={noteWidth(mark)}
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
          width={noteWidth(mark)-20}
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
        pointerLength={Math.max(10,Math.min(22,markScreenWidth(mark,scale)*3))/scale}
        pointerWidth={Math.max(8,Math.min(18,markScreenWidth(mark,scale)*2.5))/scale}
        fill={mark.color}
        {...common}
      />
    );
  return <Line points={p} {...common} />;
});
export const TokenShape=memo(function TokenShape({
  token,
  location,
  scale,
  auth,
  animate = true,
  ghost = false,
  selected = false,
}: {
  token: Token;
  location: import("../../shared/model").Location;
  scale: number;
  auth: Auth;
  animate?: boolean;
  ghost?: boolean;
  selected?: boolean;
}) {
  const group = useRef<Konva.Group>(null);
  const initialPosition = useRef({ x: token.x, y: token.y });
  useLayoutEffect(() => {
    const node = group.current;
    if (!node) return;
    if (
      !animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      node.position({ x: token.x, y: token.y });
      return;
    }
    if(node.x()===token.x&&node.y()===token.y)return;
    const motion = new Konva.Tween({
      node,
      x: token.x,
      y: token.y,
      duration: 0.22,
      easing: Konva.Easings.EaseInOut,
    });
    motion.play();
    return () => motion.destroy();
  }, [token.x, token.y, animate]);
  const r = tokenRadius(token, location, scale),
    letterSize = r * 0.95;
  const indicator = tokenIndicatorRadius(token, location, scale);
  const img = useImage(indicator ? undefined : token.image, auth);
  const own = auth.role === "player" && token.owner === auth.participantId;
  const halo = tokenVisualRadius(token, location, scale);
  return (
    <Group
      ref={group}
      opacity={ghost ? 0.65 : 1}
      x={initialPosition.current.x}
      y={initialPosition.current.y}
      listening={false}
    >
      {(own || selected) && <Circle radius={(halo + 5) / scale} stroke={selected ? "#ffd45b" : "#62b8ff"}
        strokeWidth={2 / scale} listening={false} />}
      {!indicator && <Circle
        radius={r + 2 / scale}
        fill="#172422"
        shadowColor="#000"
        shadowBlur={8}
        shadowOpacity={0.3}
      />}
      <Circle
        radius={r}
        fill={token.color}
        stroke="#fff"
        strokeWidth={Math.min(r * 0.4, 2.5 / scale)}
      />
      {indicator ? <>
        <Circle radius={indicator / scale} stroke={token.color} strokeWidth={2 / scale} fill="#172422" opacity={0.85} />
        <Text x={-indicator / scale} y={-5.5 / scale} width={indicator * 2 / scale} align="center"
          fontSize={11 / scale} fontStyle="bold" fill="#fff" text={Array.from(token.name)[0]?.toUpperCase() ?? "?"} />
      </> : img ? (
        <Group
          clipFunc={(ctx) => {
            ctx.arc(0, 0, tokenImageRadius(r, scale), 0, Math.PI * 2);
          }}
        >
          <KImage image={img} x={-r} y={-r} width={r * 2} height={r * 2}
            crop={{ x: (img.naturalWidth - Math.min(img.naturalWidth, img.naturalHeight)) / 2,
              y: (img.naturalHeight - Math.min(img.naturalWidth, img.naturalHeight)) / 2,
              width: Math.min(img.naturalWidth, img.naturalHeight), height: Math.min(img.naturalWidth, img.naturalHeight) }} />
        </Group>
      ) : (
        <Text
          x={-r}
          y={-letterSize / 2}
          width={r * 2}
          align="center"
          text={token.name.charAt(0).toUpperCase()}
          fontSize={letterSize}
          fontStyle="bold"
          fill="#fff"
        />
      )}
    </Group>
  );
});
