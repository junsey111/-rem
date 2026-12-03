import { shine } from "@remotion/effects/shine";
import React from "react";
import {
  CanvasImage,
  Interactive,
  staticFile,
  useCurrentFrame,
  type InteractivitySchema,
} from "remotion";
import { clamp } from "../lib/math";
import { CX, CY } from "../stage";
import * as field from "./schema";

export type GiftId =
  | "airplane"
  | "bouquet"
  | "cake"
  | "castle"
  | "cloud"
  | "coffee"
  | "crown"
  | "donut"
  | "drum"
  | "firework"
  | "gem"
  | "gg"
  | "heart"
  | "lion"
  | "panda"
  | "perfume"
  | "ring"
  | "rocket"
  | "rose";

type GiftArtProps = {
  /** public/gifts/ 下的礼物图名（与 App 内置礼物图一一对应） */
  readonly gift: GiftId;
  readonly x?: number;
  readonly y?: number;
  readonly size?: number;
  /** 0..1：礼物自身颜色晕开的辉光强度 */
  readonly bloom?: number;
  readonly bloomBlur?: number;
  /** 悬浮时上下浮动的幅度 px */
  readonly float?: number;
  readonly floatSpeed?: number;
  /** 悬浮时左右轻摆的角度 */
  readonly sway?: number;
  /** 第一次扫光开始的帧（负数为不扫光） */
  readonly shineAt?: number;
  /** 扫光重复间隔帧数（0 为只扫一次） */
  readonly shineEvery?: number;
  readonly shineFrames?: number;
  readonly shineAngle?: number;
  readonly style?: React.CSSProperties;
};

const fill: React.CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  width: "100%",
  height: "100%",
};

/**
 * 礼物主体。三层叠出“有光泽的实物”而不是一张贴图：
 * 1. 把礼物图自身模糊提亮垫在后面，辉光颜色天然和礼物一致；
 * 2. 礼物图本体，带一道沿轮廓裁切的高光扫过；
 * 3. 轻微的悬浮与摇摆，避免入场后完全静止。
 * 入场 / 离场的位移、缩放、旋转由合成里的 style 关键帧控制。
 */
const GiftArtInner: React.FC<GiftArtProps> = ({
  gift,
  x = CX,
  y = CY,
  size = 320,
  bloom = 0.7,
  bloomBlur = 26,
  float = 7,
  floatSpeed = 0.085,
  sway = 1.6,
  shineAt = 20,
  shineEvery = 0,
  shineFrames = 20,
  shineAngle = 24,
  style,
}) => {
  const frame = useCurrentFrame();
  const src = staticFile(`gifts/${gift}.png`);

  let local = frame - shineAt;
  if (shineAt >= 0 && shineEvery > 0 && local >= 0) {
    local %= shineEvery;
  }
  const shining = shineAt >= 0 && local >= 0 && local <= shineFrames;
  const progress = clamp(local / Math.max(1, shineFrames));

  const bob = Math.sin(frame * floatSpeed) * float;
  const tilt = Math.sin(frame * floatSpeed * 0.62 + 1.1) * sway;

  return (
    <div
      style={{
        position: "absolute",
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        ...style,
      }}
    >
      <div
        style={{
          ...fill,
          translate: `0px ${bob.toFixed(2)}px`,
          rotate: `${tilt.toFixed(2)}deg`,
        }}
      >
        {bloom > 0 ? (
          <div
            style={{
              ...fill,
              opacity: bloom,
              scale: 1.1,
              filter: `blur(${bloomBlur}px) saturate(1.7) brightness(1.25)`,
            }}
          >
            <CanvasImage
              src={src}
              width={size}
              height={size}
              fit="contain"
              showInTimeline={false}
            />
          </div>
        ) : null}
        <CanvasImage
          src={src}
          width={size}
          height={size}
          fit="contain"
          showInTimeline={false}
          effects={[
            shine({
              progress,
              angle: shineAngle,
              haloSigma: size * 0.3,
              coreSigma: size * 0.08,
              haloIntensity: 0.28,
              coreIntensity: 0.62,
              disabled: !shining,
            }),
          ]}
        />
      </div>
    </div>
  );
};

export const GiftArt = Interactive.create({
  Component: GiftArtInner,
  layout: "none",
  schema: {
    x: field.num("中心 X", CX, -400, 1120),
    y: field.num("中心 Y", CY, -400, 1840),
    size: field.num("尺寸", 320, 40, 900),
    bloom: field.num("辉光强度", 0.7, 0, 1, 0.01),
    bloomBlur: field.num("辉光范围", 26, 0, 80),
    float: field.num("悬浮幅度", 7, 0, 60, 0.5),
    floatSpeed: field.num("悬浮速度", 0.085, 0, 0.5, 0.005),
    sway: field.num("轻摆角度", 1.6, 0, 20, 0.1),
    shineAt: field.num("扫光开始帧", 20, -1, 300),
    shineEvery: field.num("扫光间隔（0 为一次）", 0, 0, 300),
    shineFrames: field.num("扫光时长", 20, 2, 120),
    shineAngle: field.num("扫光角度", 24, -90, 90),
  } as const satisfies InteractivitySchema,
});
