import React from "react";
import {
  Interactive,
  useCurrentFrame,
  useVideoConfig,
  type InteractivitySchema,
} from "remotion";
import { mixColor, rgba } from "../lib/color";
import { clamp, easeOutCubic, easeOutExpo, envelope, TAU } from "../lib/math";
import { makeRng } from "../lib/rng";
import { CX, CY, STAGE_H } from "../stage";
import * as field from "./schema";

/* -------------------------------------------------------------------------- */
/* Vignette：四周压暗，让直播画面退后、特效更突出                               */
/* -------------------------------------------------------------------------- */

type VignetteProps = {
  readonly color?: string;
  readonly strength?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const VignetteInner: React.FC<VignetteProps> = ({
  color = "#0a0518",
  strength = 0.45,
  fadeIn = 10,
  fadeOut = 14,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const a = envelope(frame, durationInFrames, fadeIn, fadeOut) * strength;
  const centerY = ((CY / STAGE_H) * 100).toFixed(1);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: `radial-gradient(ellipse 88% 60% at 50% ${centerY}%, ${rgba(color, a * 0.2)} 0%, ${rgba(color, a * 0.55)} 58%, ${rgba(color, a)} 100%)`,
      }}
    />
  );
};

export const Vignette = Interactive.create({
  Component: VignetteInner,
  layout: "absolute-fill",
  schema: {
    color: field.color("颜色", "#0a0518"),
    strength: field.num("强度", 0.45, 0, 1, 0.01),
    ...field.fades(10, 14),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Wash：自上而下的氛围色罩（深海蓝、梦幻紫等）                                 */
/* -------------------------------------------------------------------------- */

type WashProps = {
  readonly top?: string;
  readonly bottom?: string;
  readonly strength?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const WashInner: React.FC<WashProps> = ({
  top = "#3a1c8f",
  bottom = "#0a0518",
  strength = 0.3,
  fadeIn = 12,
  fadeOut = 16,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const a = envelope(frame, durationInFrames, fadeIn, fadeOut) * strength;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: `linear-gradient(180deg, ${rgba(top, a)} 0%, ${rgba(top, a * 0.4)} 42%, ${rgba(bottom, a * 0.55)} 100%)`,
      }}
    />
  );
};

export const Wash = Interactive.create({
  Component: WashInner,
  layout: "absolute-fill",
  schema: {
    top: field.color("上方颜色", "#3a1c8f"),
    bottom: field.color("下方颜色", "#0a0518"),
    strength: field.num("强度", 0.3, 0, 1, 0.01),
    ...field.fades(12, 16),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Glow：柔和径向光晕，可呼吸                                                   */
/* -------------------------------------------------------------------------- */

type GlowProps = {
  readonly x?: number;
  readonly y?: number;
  readonly radius?: number;
  readonly color?: string;
  readonly core?: string;
  readonly intensity?: number;
  readonly pulse?: number;
  readonly pulseSpeed?: number;
  readonly squash?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const GlowInner: React.FC<GlowProps> = ({
  x = CX,
  y = CY,
  radius = 320,
  color = "#ff5fa2",
  core = "#ffffff",
  intensity = 0.7,
  pulse = 0.06,
  pulseSpeed = 0.16,
  squash = 1,
  fadeIn = 10,
  fadeOut = 14,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const env = envelope(frame, durationInFrames, fadeIn, fadeOut);
  const breathe = 1 + pulse * Math.sin(frame * pulseSpeed);
  const a = intensity * env * (1 - pulse + pulse * breathe);
  const r = radius * breathe * (0.82 + 0.18 * env);
  return (
    <div
      style={{
        position: "absolute",
        left: x - r,
        top: y - r * squash,
        width: r * 2,
        height: r * 2 * squash,
        background: `radial-gradient(ellipse closest-side, ${rgba(core, a)} 0%, ${rgba(mixColor(core, color, 0.55), a * 0.82)} 12%, ${rgba(color, a * 0.5)} 32%, ${rgba(color, a * 0.2)} 56%, ${rgba(color, a * 0.06)} 80%, ${rgba(color, 0)} 100%)`,
      }}
    />
  );
};

export const Glow = Interactive.create({
  Component: GlowInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    radius: field.num("半径", 320, 20, 900),
    color: field.color("光晕颜色", "#ff5fa2"),
    core: field.color("亮核颜色", "#ffffff"),
    intensity: field.num("亮度", 0.7, 0, 1, 0.01),
    pulse: field.num("呼吸幅度", 0.06, 0, 0.4, 0.01),
    pulseSpeed: field.num("呼吸速度", 0.16, 0, 1, 0.01),
    squash: field.num("纵向压扁", 1, 0.1, 2, 0.01),
    ...field.fades(10, 14),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* LightRays：从中心放射的体积光，两层反向慢转，每道光独立明灭                   */
/* -------------------------------------------------------------------------- */

const RAY_MASK =
  "radial-gradient(circle closest-side, rgba(0,0,0,1) 0%, rgba(0,0,0,0.92) 20%, rgba(0,0,0,0.45) 52%, rgba(0,0,0,0.12) 80%, rgba(0,0,0,0) 100%)";

/**
 * 用不等宽、不等亮的扇形拼出锥形渐变。光束宽度和间距带随机抖动，
 * 否则会像均匀的风扇叶片，显得很假。
 */
const rayGradient = (
  seed: number,
  count: number,
  tint: string,
  alpha: number,
  rotation: number,
  frame: number,
) => {
  const rng = makeRng(seed);
  const slot = 360 / count;
  const stops: string[] = [];
  for (let i = 0; i < count; i++) {
    const center = (i + 0.5 + rng.range(-0.15, 0.15)) * slot;
    const half = slot * rng.range(0.14, 0.36);
    const strength = rng.range(0.45, 1);
    const flicker =
      0.72 +
      0.28 * Math.sin(frame * rng.range(0.05, 0.16) + rng.range(0, TAU));
    stops.push(
      `${rgba(tint, 0)} ${(center - half).toFixed(2)}deg`,
      `${rgba(tint, alpha * strength * flicker)} ${center.toFixed(2)}deg`,
      `${rgba(tint, 0)} ${(center + half).toFixed(2)}deg`,
    );
  }
  return `conic-gradient(from ${rotation.toFixed(2)}deg, ${stops.join(", ")})`;
};

type LightRaysProps = {
  readonly x?: number;
  readonly y?: number;
  readonly radius?: number;
  readonly color?: string;
  readonly accent?: string;
  readonly rays?: number;
  readonly speed?: number;
  readonly intensity?: number;
  readonly seed?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const LightRaysInner: React.FC<LightRaysProps> = ({
  x = CX,
  y = CY,
  radius = 620,
  color = "#ffd166",
  accent = "#ffffff",
  rays = 18,
  speed = 7,
  intensity = 0.6,
  seed = 1,
  fadeIn = 12,
  fadeOut = 16,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const a = envelope(frame, durationInFrames, fadeIn, fadeOut) * intensity;
  // 出现时从中心“绽开”
  const size = radius * 2 * (0.55 + 0.45 * easeOutExpo(frame / 16));
  const turn = (frame / fps) * speed;
  const box: React.CSSProperties = {
    position: "absolute",
    left: x - size / 2,
    top: y - size / 2,
    width: size,
    height: size,
    borderRadius: "50%",
    maskImage: RAY_MASK,
    WebkitMaskImage: RAY_MASK,
  };
  return (
    <>
      <div
        style={{
          ...box,
          background: rayGradient(seed, rays, color, a, turn, frame),
          filter: `blur(${(radius * 0.014).toFixed(1)}px)`,
        }}
      />
      <div
        style={{
          ...box,
          background: rayGradient(
            seed + 17,
            Math.round(rays * 1.6),
            accent,
            a * 0.7,
            -turn * 1.4,
            frame,
          ),
          filter: `blur(${(radius * 0.006).toFixed(1)}px)`,
          mixBlendMode: "screen",
        }}
      />
    </>
  );
};

export const LightRays = Interactive.create({
  Component: LightRaysInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    radius: field.num("半径", 620, 100, 1400),
    color: field.color("主光颜色", "#ffd166"),
    accent: field.color("细光颜色", "#ffffff"),
    rays: field.num("光束数量", 18, 4, 60),
    speed: field.num("旋转速度（度/秒）", 7, -60, 60, 0.5),
    intensity: field.num("亮度", 0.6, 0, 1, 0.01),
    seed: field.num("随机种子", 1, 0, 9999),
    ...field.fades(12, 16),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Shockwave：向外扩散的冲击波光环，图层时长即扩散时长                          */
/* -------------------------------------------------------------------------- */

type ShockwaveProps = {
  readonly x?: number;
  readonly y?: number;
  readonly radius?: number;
  readonly color?: string;
  readonly core?: string;
  readonly thickness?: number;
  readonly intensity?: number;
  readonly squash?: number;
};

const ShockwaveInner: React.FC<ShockwaveProps> = ({
  x = CX,
  y = CY,
  radius = 420,
  color = "#ffd166",
  core = "#ffffff",
  thickness = 46,
  intensity = 0.9,
  squash = 1,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = clamp(frame / Math.max(1, durationInFrames - 1));
  // 先快后慢地扩散，同时变细变淡
  const rho = radius * (1 - Math.pow(1 - t, 2.6));
  const w = thickness * (1 - 0.55 * t);
  const a = intensity * Math.pow(1 - t, 1.6) * clamp(t * 9);
  const outer = radius + thickness;
  const c = (rho / outer) * 100;
  const hw = (w / outer) * 50;
  const stop = (pct: number) => `${clamp(pct, 0, 100).toFixed(2)}%`;
  return (
    <div
      style={{
        position: "absolute",
        left: x - outer,
        top: y - outer * squash,
        width: outer * 2,
        height: outer * 2 * squash,
        // 内侧拖一段柔和余晖，外沿收得更利落，更像真实的冲击波
        background: `radial-gradient(ellipse closest-side, ${rgba(color, 0)} ${stop(c - hw * 2.4)}, ${rgba(color, a * 0.5)} ${stop(c - hw * 0.6)}, ${rgba(core, a)} ${stop(c)}, ${rgba(color, a * 0.5)} ${stop(c + hw * 0.4)}, ${rgba(color, 0)} ${stop(c + hw)})`,
      }}
    />
  );
};

export const Shockwave = Interactive.create({
  Component: ShockwaveInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    radius: field.num("最大半径", 420, 40, 1200),
    color: field.color("光环颜色", "#ffd166"),
    core: field.color("亮芯颜色", "#ffffff"),
    thickness: field.num("粗细", 46, 4, 200),
    intensity: field.num("亮度", 0.9, 0, 1, 0.01),
    squash: field.num("纵向压扁", 1, 0.1, 2, 0.01),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Flash：爆发瞬间的闪光，两帧冲到峰值后迅速衰减                                */
/* -------------------------------------------------------------------------- */

type FlashProps = {
  readonly x?: number;
  readonly y?: number;
  readonly radius?: number;
  readonly color?: string;
  readonly intensity?: number;
};

const FlashInner: React.FC<FlashProps> = ({
  x = CX,
  y = CY,
  radius = 520,
  color = "#fff1c9",
  intensity = 0.85,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = clamp(frame / Math.max(1, durationInFrames));
  const a = intensity * clamp((frame + 1) / 2) * Math.pow(1 - t, 2.2);
  const r = radius * (0.7 + 0.5 * easeOutCubic(t));
  return (
    <div
      style={{
        position: "absolute",
        left: x - r,
        top: y - r,
        width: r * 2,
        height: r * 2,
        background: `radial-gradient(circle closest-side, ${rgba("#ffffff", a)} 0%, ${rgba(color, a * 0.7)} 22%, ${rgba(color, a * 0.25)} 55%, ${rgba(color, 0)} 100%)`,
      }}
    />
  );
};

export const Flash = Interactive.create({
  Component: FlashInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    radius: field.num("半径", 520, 40, 1400),
    color: field.color("颜色", "#fff1c9"),
    intensity: field.num("亮度", 0.85, 0, 1, 0.01),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Streak：横向拉丝的镜头光斑                                                   */
/* -------------------------------------------------------------------------- */

type StreakProps = {
  readonly x?: number;
  readonly y?: number;
  readonly length?: number;
  readonly thickness?: number;
  readonly color?: string;
  readonly intensity?: number;
  readonly angle?: number;
};

const StreakInner: React.FC<StreakProps> = ({
  x = CX,
  y = CY,
  length = 640,
  thickness = 26,
  color = "#9fd8ff",
  intensity = 0.9,
  angle = 0,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = clamp(frame / Math.max(1, durationInFrames));
  const a = intensity * clamp((frame + 1) / 3) * Math.pow(1 - t, 1.5);
  const len = length * (0.35 + 0.65 * easeOutCubic(frame / 7));
  const bar = (h: number, alpha: number, tint: string): React.CSSProperties => ({
    position: "absolute",
    left: x - len / 2,
    top: y - h / 2,
    width: len,
    height: h,
    rotate: `${angle}deg`,
    background: `radial-gradient(ellipse closest-side, ${rgba("#ffffff", alpha)} 0%, ${rgba(tint, alpha * 0.6)} 28%, ${rgba(tint, alpha * 0.18)} 62%, ${rgba(tint, 0)} 100%)`,
  });
  return (
    <>
      <div style={bar(thickness * 3, a * 0.55, color)} />
      <div style={bar(thickness, a, color)} />
    </>
  );
};

export const Streak = Interactive.create({
  Component: StreakInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    length: field.num("长度", 640, 40, 1600),
    thickness: field.num("粗细", 26, 2, 200),
    color: field.color("颜色", "#9fd8ff"),
    intensity: field.num("亮度", 0.9, 0, 1, 0.01),
    angle: field.num("角度", 0, -180, 180),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Beam：自上而下的聚光灯光柱                                                   */
/* -------------------------------------------------------------------------- */

type BeamProps = {
  readonly x?: number;
  readonly topWidth?: number;
  readonly bottomWidth?: number;
  readonly length?: number;
  readonly color?: string;
  readonly intensity?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const BeamInner: React.FC<BeamProps> = ({
  x = CX,
  topWidth = 150,
  bottomWidth = 560,
  length = 860,
  color = "#ffe9a8",
  intensity = 0.55,
  fadeIn = 10,
  fadeOut = 14,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const env = envelope(frame, durationInFrames, fadeIn, fadeOut);
  const a = intensity * env * (0.92 + 0.08 * Math.sin(frame * 0.21));
  const w = bottomWidth;
  const inset = ((w - topWidth) / 2 / w) * 100;
  return (
    // 模糊要加在裁剪形状的外层，否则梯形的边会是硬边
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: -40,
        width: w,
        height: length + 40,
        filter: "blur(22px)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          clipPath: `polygon(${inset.toFixed(2)}% 0%, ${(100 - inset).toFixed(2)}% 0%, 100% 100%, 0% 100%)`,
          background: `linear-gradient(180deg, ${rgba(color, a)} 0%, ${rgba(color, a * 0.6)} 52%, ${rgba(color, 0)} 100%)`,
        }}
      />
    </div>
  );
};

export const Beam = Interactive.create({
  Component: BeamInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    topWidth: field.num("顶部宽度", 150, 10, 720),
    bottomWidth: field.num("底部宽度", 560, 40, 1400),
    length: field.num("长度", 860, 100, 1500),
    color: field.color("颜色", "#ffe9a8"),
    intensity: field.num("亮度", 0.55, 0, 1, 0.01),
    ...field.fades(10, 14),
  } as const satisfies InteractivitySchema,
});
