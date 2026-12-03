import React, { useCallback } from "react";
import {
  Interactive,
  useVideoConfig,
  type InteractivitySchema,
} from "remotion";
import { rgba } from "../lib/color";
import { DEG, easeOutCubic, envelope, TAU } from "../lib/math";
import type { ParticleSide } from "../lib/particles";
import { drawGlow } from "../lib/sprites";
import { CX, CY } from "../stage";
import { FrameCanvas, type Draw } from "./FrameCanvas";
import * as field from "./schema";

/* -------------------------------------------------------------------------- */
/* OrbitRing：环绕礼物的倾斜光环，上面有几颗拖着尾巴的光点在跑                  */
/* 礼物前后各放一层（side="back" / "front"），光环就会从礼物背后绕到身前         */
/* -------------------------------------------------------------------------- */

type OrbitRingProps = {
  readonly x?: number;
  readonly y?: number;
  readonly radius?: number;
  /** 俯视压扁比例：越小越扁 */
  readonly tilt?: number;
  /** 整个光环的倾斜角度 */
  readonly roll?: number;
  readonly thickness?: number;
  readonly color?: string;
  readonly core?: string;
  /** 光点数量 */
  readonly arcs?: number;
  /** 每颗光点的尾巴占整圈的比例 */
  readonly tail?: number;
  /** 角速度（度/帧），负值反向 */
  readonly speed?: number;
  /** 底环（整圈淡淡的轨道线）亮度 */
  readonly track?: number;
  readonly intensity?: number;
  readonly side?: ParticleSide;
  readonly blur?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const SIDES = { all: {}, back: {}, front: {} } as const;

const OrbitRingInner: React.FC<OrbitRingProps> = ({
  x = CX,
  y = CY,
  radius = 250,
  tilt = 0.3,
  roll = -14,
  thickness = 5,
  color = "#58d8ff",
  core = "#ffffff",
  arcs = 2,
  tail = 0.34,
  speed = 7,
  track = 0.16,
  intensity = 0.9,
  side = "all",
  blur = 0.6,
  fadeIn = 10,
  fadeOut = 12,
}) => {
  const { durationInFrames } = useVideoConfig();
  const draw = useCallback<Draw>(
    (ctx, frame) => {
      const master =
        envelope(frame, durationInFrames, fadeIn, fadeOut) * intensity;
      if (master <= 0.003) return;
      const r = radius * (0.72 + 0.28 * easeOutCubic(frame / 16));
      const spin = frame * speed * DEG;
      const count = Math.max(1, Math.round(arcs));
      const span = Math.min(tail, 0.96 / count);
      const forward = speed >= 0;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(roll * DEG);
      ctx.scale(1, tilt);
      // 上半圈在礼物背后，下半圈在礼物身前
      if (side !== "all") {
        const pad = r + thickness * 8;
        ctx.beginPath();
        if (side === "back") ctx.rect(-pad, -pad / tilt, pad * 2, pad / tilt);
        else ctx.rect(-pad, 0, pad * 2, pad / tilt);
        ctx.clip();
      }
      ctx.globalCompositeOperation = "lighter";

      // 淡淡的整圈轨道
      if (track > 0) {
        ctx.strokeStyle = rgba(color, master * track);
        ctx.lineWidth = thickness * 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.stroke();
      }

      // 光点的拖尾：锥形渐变从透明渐亮到头部
      const comet = (width: number, alpha: number, tint: string) => {
        const g = ctx.createConicGradient(spin, 0, 0);
        for (let i = 0; i < count; i++) {
          const head = i / count;
          if (forward) {
            // 顺时针：尾巴在头部的逆时针一侧
            const from = head - span;
            if (from >= 0) {
              g.addColorStop(from, rgba(tint, 0));
              g.addColorStop(head, rgba(tint, alpha));
              g.addColorStop(Math.min(1, head + 0.0005), rgba(tint, 0));
            } else {
              // 跨过 0 点的那条尾巴拆成两段
              g.addColorStop(0, rgba(tint, alpha * (-from / span)));
              g.addColorStop(head, rgba(tint, alpha));
              g.addColorStop(Math.min(1, head + 0.0005), rgba(tint, 0));
              g.addColorStop(1 + from, rgba(tint, 0));
              g.addColorStop(1, rgba(tint, alpha * (-from / span)));
            }
          } else {
            const to = head + span;
            g.addColorStop(Math.max(0, head - 0.0005), rgba(tint, 0));
            g.addColorStop(head, rgba(tint, alpha));
            g.addColorStop(Math.min(1, to), rgba(tint, 0));
          }
        }
        ctx.strokeStyle = g;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.stroke();
      };
      comet(thickness * 3.2, master * 0.3, color);
      comet(thickness, master, color);
      comet(thickness * 0.4, master, core);

      // 头部的亮点
      for (let i = 0; i < count; i++) {
        const a = spin + (i / count) * TAU;
        ctx.save();
        ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
        ctx.scale(1, 1 / tilt);
        ctx.globalAlpha = master;
        drawGlow(ctx, thickness * 4.2, color, core);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
    [arcs, color, core, durationInFrames, fadeIn, fadeOut, intensity, radius, roll, side, speed, tail, thickness, tilt, track, x, y],
  );
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const OrbitRing = Interactive.create({
  Component: OrbitRingInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    radius: field.num("半径", 250, 20, 800),
    tilt: field.num("俯视压扁", 0.3, 0.05, 1, 0.01),
    roll: field.num("倾斜角度", -14, -90, 90),
    thickness: field.num("粗细", 5, 1, 40, 0.5),
    color: field.color("颜色", "#58d8ff"),
    core: field.color("亮芯颜色", "#ffffff"),
    arcs: field.num("光点数量", 2, 1, 8),
    tail: field.num("拖尾长度", 0.34, 0.02, 0.9, 0.01),
    speed: field.num("角速度（度/帧）", 7, -40, 40, 0.5),
    track: field.num("轨道线亮度", 0.16, 0, 1, 0.01),
    intensity: field.num("亮度", 0.9, 0, 1, 0.01),
    side: {
      type: "enum",
      default: "all",
      description: "显示哪一侧（礼物前/后）",
      variants: SIDES,
    },
    blur: field.num("虚化", 0.6, 0, 20, 0.1),
    ...field.fades(10, 12),
  } as const satisfies InteractivitySchema,
});
