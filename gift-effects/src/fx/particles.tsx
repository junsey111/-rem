import React, { useCallback, useMemo } from "react";
import {
  Interactive,
  useVideoConfig,
  type InteractivitySchema,
} from "remotion";
import { rgba } from "../lib/color";
import { clamp, DEG, easeOutCubic, envelope, lerp, TAU } from "../lib/math";
import {
  makeParticle,
  renderParticles,
  type Particle,
  type ParticleSide,
} from "../lib/particles";
import { makeRng } from "../lib/rng";
import { drawGlow, drawSprite, type SpriteKind } from "../lib/sprites";
import { CX, CY, STAGE_H, STAGE_W } from "../stage";
import { FrameCanvas, type Draw } from "./FrameCanvas";
import * as field from "./schema";

/*
 * 这里的图层都是“程序化粒子”：数量、范围、颜色等参数可以在 Studio 面板里调，
 * 但单个粒子的位置由随机种子决定，不能在画面上逐个拖动。
 */

const DEFAULT_GOLD = ["#fff3c4", "#ffd166", "#ffffff"] as const;

const useParticleDraw = (
  particles: readonly Particle[],
  fadeIn: number,
  fadeOut: number,
  side: ParticleSide = "all",
): Draw => {
  const { durationInFrames } = useVideoConfig();
  return useCallback(
    (ctx, frame) => {
      renderParticles(
        ctx,
        particles,
        frame,
        envelope(frame, durationInFrames, fadeIn, fadeOut),
        side,
      );
    },
    [particles, durationInFrames, fadeIn, fadeOut, side],
  );
};

/* -------------------------------------------------------------------------- */
/* Sparkles：在一片椭圆区域里随机闪现的星光                                     */
/* -------------------------------------------------------------------------- */

type SparklesProps = {
  readonly x?: number;
  readonly y?: number;
  readonly spreadX?: number;
  readonly spreadY?: number;
  /** 0..1 中心留空比例，避免星光盖住礼物本体 */
  readonly hollow?: number;
  readonly count?: number;
  readonly kind?: SpriteKind;
  readonly colors?: readonly string[];
  readonly size?: number;
  readonly seed?: number;
  readonly blur?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const SparklesInner: React.FC<SparklesProps> = ({
  x = CX,
  y = CY,
  spreadX = 300,
  spreadY = 300,
  hollow = 0.3,
  count = 40,
  kind = "star",
  colors = DEFAULT_GOLD,
  size = 18,
  seed = 1,
  blur = 0,
  fadeIn = 8,
  fadeOut = 12,
}) => {
  const { durationInFrames } = useVideoConfig();
  const particles = useMemo(() => {
    const rng = makeRng(seed);
    const list: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const life = rng.range(14, 32);
      const r = lerp(hollow, 1, Math.sqrt(rng.next()));
      const a = rng.range(0, TAU);
      list.push(
        makeParticle(rng, kind, rng.pick(colors), {
          born: rng.range(-8, Math.max(1, durationInFrames - 10)),
          life,
          x: x + Math.cos(a) * r * spreadX,
          y: y + Math.sin(a) * r * spreadY,
          vx: rng.range(-0.25, 0.25),
          vy: rng.range(-0.6, -0.05),
          size: size * rng.range(0.35, 1.2),
          pop: 1,
          fadeIn: life * 0.4,
          fadeOut: 0.6,
          twinkle: 0.2,
        }),
      );
    }
    return list;
  }, [colors, count, durationInFrames, hollow, kind, seed, size, spreadX, spreadY, x, y]);
  const draw = useParticleDraw(particles, fadeIn, fadeOut);
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Sparkles = Interactive.create({
  Component: SparklesInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    spreadX: field.num("横向范围", 300, 10, 800),
    spreadY: field.num("纵向范围", 300, 10, 1200),
    hollow: field.num("中心留空", 0.3, 0, 0.95, 0.01),
    count: field.num("数量", 40, 0, 300),
    kind: field.sprite("star"),
    colors: field.colors("颜色", DEFAULT_GOLD),
    size: field.num("大小", 18, 2, 120),
    seed: field.num("随机种子", 1, 0, 9999),
    blur: field.num("虚化", 0, 0, 20, 0.5),
    ...field.fades(8, 12),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Burst：从一点炸开的粒子（礼花、花瓣、彩纸、碎钻）                            */
/* -------------------------------------------------------------------------- */

type BurstProps = {
  readonly x?: number;
  readonly y?: number;
  readonly count?: number;
  readonly kind?: SpriteKind;
  readonly colors?: readonly string[];
  readonly size?: number;
  /** 初速度 px/帧 */
  readonly speed?: number;
  /** 0..1：越大越接近“等速球壳”，越小越像实心喷发 */
  readonly shell?: number;
  /** 喷射方向（度，0 向右，-90 向上） */
  readonly direction?: number;
  /** 喷射张角（度，360 为全向） */
  readonly spread?: number;
  readonly gravity?: number;
  readonly drag?: number;
  readonly life?: number;
  /** 发射持续帧数（0 为同一帧全部喷出） */
  readonly stagger?: number;
  /** 发射点的随机半径 */
  readonly origin?: number;
  readonly sway?: number;
  readonly seed?: number;
  readonly blur?: number;
};

const BurstInner: React.FC<BurstProps> = ({
  x = CX,
  y = CY,
  count = 60,
  kind = "spark",
  colors = DEFAULT_GOLD,
  size = 12,
  speed = 22,
  shell = 0.3,
  direction = -90,
  spread = 360,
  gravity = 0.25,
  drag = 0.07,
  life = 42,
  stagger = 0,
  origin = 6,
  sway = 0,
  seed = 1,
  blur = 0,
}) => {
  const particles = useMemo(() => {
    const rng = makeRng(seed);
    const list: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (direction + rng.range(-spread / 2, spread / 2)) * DEG;
      const v =
        speed * lerp(rng.range(0.22, 1), rng.range(0.86, 1.04), shell);
      const o = rng.range(0, origin);
      const oa = rng.range(0, TAU);
      list.push(
        makeParticle(rng, kind, rng.pick(colors), {
          born: rng.range(0, stagger),
          life: life * rng.range(0.7, 1.15),
          x: x + Math.cos(oa) * o,
          y: y + Math.sin(oa) * o,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          size: size * rng.range(0.55, 1.3),
          drag: drag * rng.range(0.85, 1.2),
          gravity,
          swayAmp: sway * rng.range(0.4, 1),
          swayFreq: rng.range(0.08, 0.2),
          fadeIn: 1,
          fadeOut: 0.4,
        }),
      );
    }
    return list;
  }, [colors, count, direction, drag, gravity, kind, life, origin, seed, shell, size, speed, spread, stagger, sway, x, y]);
  const draw = useParticleDraw(particles, 0, 0);
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Burst = Interactive.create({
  Component: BurstInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("发射点 X", CX, -200, 920),
    y: field.num("发射点 Y", CY, -200, 1640),
    count: field.num("数量", 60, 0, 400),
    kind: field.sprite("spark"),
    colors: field.colors("颜色", DEFAULT_GOLD),
    size: field.num("大小", 12, 1, 120),
    speed: field.num("初速度", 22, 0, 90, 0.5),
    shell: field.num("球壳感", 0.3, 0, 1, 0.01),
    direction: field.num("方向（度）", -90, -360, 360),
    spread: field.num("张角（度）", 360, 0, 360),
    gravity: field.num("重力", 0.25, -2, 2, 0.01),
    drag: field.num("阻力", 0.07, 0, 0.4, 0.005),
    life: field.num("寿命（帧）", 42, 4, 200),
    stagger: field.num("发射持续帧数", 0, 0, 90),
    origin: field.num("发射点半径", 6, 0, 300),
    sway: field.num("飘摆幅度", 0, 0, 80),
    seed: field.num("随机种子", 1, 0, 9999),
    blur: field.num("虚化", 0, 0, 20, 0.5),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Drift：持续飘落 / 上升的氛围粒子（花瓣雨、爱心、气泡、金粉）                 */
/* -------------------------------------------------------------------------- */

type DriftProps = {
  readonly kind?: SpriteKind;
  readonly colors?: readonly string[];
  readonly count?: number;
  readonly size?: number;
  /** 纵向速度 px/帧（恒为正，方向由 fromY → toY 决定） */
  readonly speed?: number;
  /** 横向风速 px/帧 */
  readonly wind?: number;
  readonly sway?: number;
  readonly xMin?: number;
  readonly xMax?: number;
  readonly fromY?: number;
  readonly toY?: number;
  readonly opacity?: number;
  readonly seed?: number;
  readonly blur?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const DriftInner: React.FC<DriftProps> = ({
  kind = "petal",
  colors = ["#ff5f8f", "#ff8fb1", "#ffd0dc"],
  count = 36,
  size = 26,
  speed = 7,
  wind = 0,
  sway = 26,
  xMin = -20,
  xMax = STAGE_W + 20,
  fromY = -60,
  toY = STAGE_H * 0.86,
  opacity = 1,
  seed = 1,
  blur = 0,
  fadeIn = 10,
  fadeOut = 14,
}) => {
  const { durationInFrames } = useVideoConfig();
  const particles = useMemo(() => {
    const rng = makeRng(seed);
    const list: Particle[] = [];
    const distance = Math.abs(toY - fromY);
    const dir = toY >= fromY ? 1 : -1;
    for (let i = 0; i < count; i++) {
      // depth：近大远小、近快远慢，形成前后层次
      const depth = rng.range(0.55, 1.3);
      const v = Math.max(0.2, speed * depth * rng.range(0.8, 1.2));
      const life = distance / v;
      list.push(
        makeParticle(rng, kind, rng.pick(colors), {
          // 允许负的出生帧：特效一开始画面里就已经有粒子在飘
          born: rng.range(-life * 0.7, durationInFrames - 6),
          life,
          x: rng.range(xMin, xMax),
          y: fromY,
          vx: wind * depth,
          vy: v * dir,
          size: size * depth * rng.range(0.7, 1.15),
          swayAmp: sway * rng.range(0.4, 1),
          swayFreq: rng.range(0.035, 0.09),
          alpha: opacity * clamp(0.4 + 0.6 * depth),
          fadeIn: 6,
          fadeOut: 0.28,
        }),
      );
    }
    return list;
  }, [colors, count, durationInFrames, fromY, kind, opacity, seed, size, speed, sway, toY, wind, xMax, xMin]);
  const draw = useParticleDraw(particles, fadeIn, fadeOut);
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Drift = Interactive.create({
  Component: DriftInner,
  layout: "absolute-fill",
  schema: {
    kind: field.sprite("petal"),
    colors: field.colors("颜色", ["#ff5f8f", "#ff8fb1", "#ffd0dc"]),
    count: field.num("数量", 36, 0, 300),
    size: field.num("大小", 26, 2, 160),
    speed: field.num("速度", 7, 0.2, 60, 0.1),
    wind: field.num("横向风速", 0, -20, 20, 0.1),
    sway: field.num("飘摆幅度", 26, 0, 160),
    xMin: field.num("横向起点", -20, -400, 1100),
    xMax: field.num("横向终点", STAGE_W + 20, -400, 1100),
    fromY: field.num("出发高度", -60, -300, 1740),
    toY: field.num("消失高度", STAGE_H * 0.86, -300, 1740),
    opacity: field.num("不透明度", 1, 0, 1, 0.01),
    seed: field.num("随机种子", 1, 0, 9999),
    blur: field.num("虚化", 0, 0, 20, 0.5),
    ...field.fades(10, 14),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Swirl：绕礼物旋转的粒子环。前后各放一层（side），礼物夹在中间才有立体感       */
/* -------------------------------------------------------------------------- */

type SwirlProps = {
  readonly x?: number;
  readonly y?: number;
  readonly radius?: number;
  readonly radiusEnd?: number;
  /** 椭圆压扁比例：越小越像俯视的圆环 */
  readonly tilt?: number;
  /** 轨道带的纵向厚度 */
  readonly band?: number;
  readonly count?: number;
  readonly kind?: SpriteKind;
  readonly colors?: readonly string[];
  readonly size?: number;
  /** 角速度（度/帧），负值反向 */
  readonly speed?: number;
  /** 每帧纵向漂移 px（负值上升） */
  readonly rise?: number;
  readonly life?: number;
  readonly side?: ParticleSide;
  readonly seed?: number;
  readonly blur?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const SWIRL_SIDES = { all: {}, back: {}, front: {} } as const;

const SwirlInner: React.FC<SwirlProps> = ({
  x = CX,
  y = CY,
  radius = 230,
  radiusEnd = 260,
  tilt = 0.34,
  band = 120,
  count = 34,
  kind = "petal",
  colors = ["#ff5f8f", "#ff8fb1", "#ffd0dc"],
  size = 24,
  speed = 4.2,
  rise = -0.5,
  life = 70,
  side = "all",
  seed = 1,
  blur = 0,
  fadeIn = 8,
  fadeOut = 14,
}) => {
  const { durationInFrames } = useVideoConfig();
  const particles = useMemo(() => {
    const rng = makeRng(seed);
    const list: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const k = rng.range(0.72, 1.18);
      const lifespan = life * rng.range(0.7, 1.2);
      list.push(
        makeParticle(rng, kind, rng.pick(colors), {
          born: rng.range(-lifespan * 0.45, durationInFrames - lifespan * 0.4),
          life: lifespan,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          size: size * rng.range(0.6, 1.25),
          fadeIn: 8,
          fadeOut: 0.3,
          orbit: {
            cx: x,
            cy: y + rng.range(-band / 2, band / 2),
            r0: radius * k,
            r1: radiusEnd * k,
            tilt,
            theta: rng.range(0, TAU),
            omega: speed * DEG * rng.range(0.7, 1.3),
            rise: rise * rng.range(0.5, 1.4),
          },
        }),
      );
    }
    return list;
  }, [band, colors, count, durationInFrames, kind, life, radius, radiusEnd, rise, seed, size, speed, tilt, x, y]);
  const draw = useParticleDraw(particles, fadeIn, fadeOut, side);
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Swirl = Interactive.create({
  Component: SwirlInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("中心 X", CX, -200, 920),
    y: field.num("中心 Y", CY, -200, 1640),
    radius: field.num("起始半径", 230, 10, 800),
    radiusEnd: field.num("结束半径", 260, 10, 800),
    tilt: field.num("俯视压扁", 0.34, 0.05, 1, 0.01),
    band: field.num("轨道厚度", 120, 0, 800),
    count: field.num("数量", 34, 0, 300),
    kind: field.sprite("petal"),
    colors: field.colors("颜色", ["#ff5f8f", "#ff8fb1", "#ffd0dc"]),
    size: field.num("大小", 24, 2, 160),
    speed: field.num("角速度（度/帧）", 4.2, -30, 30, 0.1),
    rise: field.num("纵向漂移", -0.5, -10, 10, 0.1),
    life: field.num("寿命（帧）", 70, 8, 240),
    side: {
      type: "enum",
      default: "all",
      description: "显示哪一侧（礼物前/后）",
      variants: SWIRL_SIDES,
    },
    seed: field.num("随机种子", 1, 0, 9999),
    blur: field.num("虚化", 0, 0, 20, 0.5),
    ...field.fades(8, 14),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Mist：缓慢流动的雾气 / 蒸汽团                                                */
/* -------------------------------------------------------------------------- */

type MistProps = {
  readonly y?: number;
  /** 纵向分布范围 */
  readonly spread?: number;
  readonly color?: string;
  readonly count?: number;
  readonly size?: number;
  readonly intensity?: number;
  /** 横向流速 px/帧 */
  readonly speed?: number;
  /** 纵向流速 px/帧（负值上升，用于蒸汽） */
  readonly rise?: number;
  readonly xMin?: number;
  readonly xMax?: number;
  readonly seed?: number;
  readonly blur?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const MistInner: React.FC<MistProps> = ({
  y = CY + 200,
  spread = 200,
  color = "#ffffff",
  count = 14,
  size = 190,
  intensity = 0.3,
  speed = 0.9,
  rise = 0,
  xMin = -80,
  xMax = STAGE_W + 80,
  seed = 1,
  blur = 18,
  fadeIn = 14,
  fadeOut = 18,
}) => {
  const { durationInFrames } = useVideoConfig();
  const blobs = useMemo(() => {
    const rng = makeRng(seed);
    const list: {
      x: number;
      y: number;
      r: number;
      vx: number;
      vy: number;
      alpha: number;
      phase: number;
      freq: number;
      stretch: number;
    }[] = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: rng.range(xMin, xMax),
        y: y + rng.range(-spread / 2, spread / 2),
        r: size * rng.range(0.6, 1.35),
        vx: speed * rng.range(0.35, 1) * rng.sign(),
        vy: rise * rng.range(0.6, 1.3),
        alpha: rng.range(0.45, 1),
        phase: rng.range(0, TAU),
        freq: rng.range(0.03, 0.07),
        stretch: rng.range(1.2, 1.9),
      });
    }
    return list;
  }, [count, rise, seed, size, speed, spread, xMax, xMin, y]);

  const draw = useCallback<Draw>(
    (ctx, frame) => {
      const master =
        envelope(frame, durationInFrames, fadeIn, fadeOut) * intensity;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const breathe = 0.75 + 0.25 * Math.sin(frame * b.freq + b.phase);
        ctx.save();
        ctx.translate(b.x + b.vx * frame, b.y + b.vy * frame);
        ctx.scale(b.stretch, 1);
        ctx.globalAlpha = master * b.alpha * breathe;
        drawSprite(ctx, "smoke", b.r * (1 + 0.004 * frame), color, color, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    [blobs, color, durationInFrames, fadeIn, fadeOut, intensity],
  );
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Mist = Interactive.create({
  Component: MistInner,
  layout: "absolute-fill",
  schema: {
    y: field.num("中心高度", CY + 200, -200, 1640),
    spread: field.num("纵向范围", 200, 0, 1200),
    color: field.color("颜色", "#ffffff"),
    count: field.num("数量", 14, 0, 80),
    size: field.num("雾团大小", 190, 20, 600),
    intensity: field.num("浓度", 0.3, 0, 1, 0.01),
    speed: field.num("横向流速", 0.9, 0, 10, 0.1),
    rise: field.num("纵向流速", 0, -10, 10, 0.1),
    xMin: field.num("横向起点", -80, -400, 1100),
    xMax: field.num("横向终点", STAGE_W + 80, -400, 1100),
    seed: field.num("随机种子", 1, 0, 9999),
    blur: field.num("虚化", 18, 0, 60, 0.5),
    ...field.fades(14, 18),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* SpeedLines：高速飞行时的速度线                                               */
/* -------------------------------------------------------------------------- */

type SpeedLinesProps = {
  /** 线条运动方向（度，0 向右，-90 向上） */
  readonly angle?: number;
  readonly count?: number;
  readonly color?: string;
  readonly length?: number;
  readonly thickness?: number;
  readonly speed?: number;
  readonly intensity?: number;
  readonly seed?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const SpeedLinesInner: React.FC<SpeedLinesProps> = ({
  angle = 135,
  count = 26,
  color = "#bfe9ff",
  length = 260,
  thickness = 3,
  speed = 46,
  intensity = 0.6,
  seed = 1,
  fadeIn = 6,
  fadeOut = 10,
}) => {
  const { durationInFrames } = useVideoConfig();
  const lines = useMemo(() => {
    const rng = makeRng(seed);
    const list: {
      across: number;
      phase: number;
      depth: number;
      len: number;
    }[] = [];
    for (let i = 0; i < count; i++) {
      list.push({
        across: rng.range(-760, 760),
        phase: rng.next(),
        depth: rng.range(0.45, 1.25),
        len: rng.range(0.5, 1.3),
      });
    }
    return list;
  }, [count, seed]);

  const draw = useCallback<Draw>(
    (ctx, frame) => {
      const master =
        envelope(frame, durationInFrames, fadeIn, fadeOut) * intensity;
      if (master <= 0.003) return;
      const dx = Math.cos(angle * DEG);
      const dy = Math.sin(angle * DEG);
      const travel = 2400;
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const along =
          ((((l.phase + (frame * speed * l.depth) / travel) % 1) + 1) % 1) *
            travel -
          travel / 2;
        const hx = CX + dx * along - dy * l.across;
        const hy = CY + dy * along + dx * l.across;
        const len = length * l.len * l.depth;
        const tx = hx - dx * len;
        const ty = hy - dy * len;
        const g = ctx.createLinearGradient(hx, hy, tx, ty);
        const a = master * clamp(0.35 + 0.65 * l.depth);
        g.addColorStop(0, rgba("#ffffff", a));
        g.addColorStop(0.18, rgba(color, a * 0.8));
        g.addColorStop(1, rgba(color, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = thickness * l.depth;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    },
    [angle, color, durationInFrames, fadeIn, fadeOut, intensity, length, lines, speed, thickness],
  );
  return <FrameCanvas draw={draw} />;
};

export const SpeedLines = Interactive.create({
  Component: SpeedLinesInner,
  layout: "absolute-fill",
  schema: {
    angle: field.num("运动方向（度）", 135, -360, 360),
    count: field.num("数量", 26, 0, 160),
    color: field.color("颜色", "#bfe9ff"),
    length: field.num("长度", 260, 10, 900),
    thickness: field.num("粗细", 3, 0.5, 24, 0.5),
    speed: field.num("速度", 46, 0, 200),
    intensity: field.num("亮度", 0.6, 0, 1, 0.01),
    seed: field.num("随机种子", 1, 0, 9999),
    ...field.fades(6, 10),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* Firework：一发完整的烟花——升空拖尾 → 闪光 → 球形绽放 → 下坠闪烁               */
/* -------------------------------------------------------------------------- */

type FireworkProps = {
  /** 绽放位置 */
  readonly x?: number;
  readonly y?: number;
  /** 绽放半径 */
  readonly radius?: number;
  readonly count?: number;
  readonly colors?: readonly string[];
  /** 升空帧数（0 为直接绽放） */
  readonly rise?: number;
  readonly launchY?: number;
  readonly gravity?: number;
  readonly seed?: number;
};

const FIREWORK_DRAG = 0.085;

const FireworkInner: React.FC<FireworkProps> = ({
  x = CX,
  y = 380,
  radius = 210,
  count = 90,
  colors = ["#ffd166", "#ff7eb6", "#ffffff"],
  rise = 14,
  launchY = STAGE_H * 0.8,
  gravity = 0.045,
  seed = 1,
}) => {
  const data = useMemo(() => {
    const rng = makeRng(seed);
    const launchX = x + rng.range(-70, 70);
    const main = colors[0] ?? "#ffd166";
    const inner = colors[1] ?? main;
    const glint = colors[2] ?? "#ffffff";
    const list: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const isInner = rng.next() < 0.32;
      const angle = rng.range(0, TAU);
      // 球面均匀分布投影到平面：外圈密、中间疏，才像真实烟花的球壳
      const proj = Math.sqrt(1 - Math.pow(rng.next(), 2));
      const reach = radius * (isInner ? 0.52 : 1) * lerp(0.35, 1, proj);
      const v = reach * FIREWORK_DRAG * rng.range(0.94, 1.06);
      list.push(
        makeParticle(rng, "spark", isInner ? inner : main, {
          born: rise,
          life: rng.range(30, 46),
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          size: rng.range(5, 9) * (isInner ? 0.85 : 1),
          drag: FIREWORK_DRAG,
          gravity,
          trail: rng.range(5, 9),
          twinkle: rng.next() < 0.45 ? 0.85 : 0.2,
          fadeIn: 0,
          fadeOut: 0.5,
        }),
      );
    }
    // 绽放后残留的闪烁星点
    const glitter = Math.round(count * 0.3);
    for (let i = 0; i < glitter; i++) {
      const angle = rng.range(0, TAU);
      const d = radius * Math.sqrt(rng.next()) * 0.95;
      const life = rng.range(12, 22);
      list.push(
        makeParticle(rng, "star", glint, {
          born: rise + rng.range(14, 34),
          life,
          x: x + Math.cos(angle) * d,
          y: y + Math.sin(angle) * d + rng.range(0, 26),
          vx: 0,
          vy: rng.range(0.4, 1.2),
          size: rng.range(8, 18),
          pop: 1,
          fadeIn: life * 0.4,
          fadeOut: 0.6,
        }),
      );
    }
    return { launchX, main, glint, list };
  }, [colors, count, gravity, radius, rise, seed, x, y]);

  const draw = useCallback<Draw>(
    (ctx, frame) => {
      const { launchX, main, glint, list } = data;
      if (rise > 0 && frame < rise) {
        // 升空：减速上冲，带一条逐渐变细的尾迹
        const at = (f: number) => {
          const t = easeOutCubic(clamp(f / rise));
          return {
            px: lerp(launchX, x, t) + Math.sin(f * 0.9) * 2.2 * (1 - t),
            py: lerp(launchY, y, t),
          };
        };
        const head = at(frame);
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        let prev = head;
        for (let s = 1; s <= 7; s++) {
          const q = at(Math.max(0, frame - s * 0.55));
          const f = 1 - s / 8;
          ctx.strokeStyle = rgba(main, 0.85 * f * f);
          ctx.lineWidth = 5 * f;
          ctx.beginPath();
          ctx.moveTo(prev.px, prev.py);
          ctx.lineTo(q.px, q.py);
          ctx.stroke();
          prev = q;
        }
        ctx.save();
        ctx.translate(head.px, head.py);
        ctx.globalAlpha = clamp((frame + 1) / 2);
        drawGlow(ctx, 16, main, "#ffffff");
        ctx.restore();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      const since = frame - rise;
      if (since >= 0 && since < 12) {
        // 绽放瞬间的闪光
        const t = since / 12;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.translate(x, y);
        ctx.globalAlpha = Math.pow(1 - t, 2) * 0.9;
        drawGlow(ctx, radius * (0.45 + 0.75 * easeOutCubic(t)), main, glint);
        ctx.restore();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      renderParticles(ctx, list, frame);
    },
    [data, launchY, rise, x, y, radius],
  );
  return <FrameCanvas draw={draw} />;
};

export const Firework = Interactive.create({
  Component: FireworkInner,
  layout: "absolute-fill",
  schema: {
    x: field.num("绽放点 X", CX, -200, 920),
    y: field.num("绽放点 Y", 380, -200, 1640),
    radius: field.num("绽放半径", 210, 20, 700),
    count: field.num("火花数量", 90, 0, 400),
    colors: field.colors("颜色（主色 / 内圈 / 闪点）", [
      "#ffd166",
      "#ff7eb6",
      "#ffffff",
    ]),
    rise: field.num("升空帧数", 14, 0, 60),
    launchY: field.num("升空起点高度", STAGE_H * 0.8, 0, 1640),
    gravity: field.num("重力", 0.045, 0, 0.5, 0.005),
    seed: field.num("随机种子", 1, 0, 9999),
  } as const satisfies InteractivitySchema,
});

/* -------------------------------------------------------------------------- */
/* 路径跟随：Trail（尾焰粒子）与 Ribbon（彗尾光带）                             */
/* -------------------------------------------------------------------------- */

/** 礼物在第 frame 帧的位置与朝向（angle 为运动方向，弧度）。必须是模块级的纯函数。 */
export type PathFn = (frame: number) => {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
};

type TrailProps = {
  readonly path: PathFn;
  /** 开始 / 结束喷射的帧 */
  readonly start?: number;
  readonly end?: number;
  /** 每帧喷出的粒子数 */
  readonly rate?: number;
  readonly kind?: SpriteKind;
  readonly colors?: readonly string[];
  readonly size?: number;
  readonly life?: number;
  /** 喷口相对礼物中心向后的距离 */
  readonly offset?: number;
  /** 喷口横向随机宽度 */
  readonly jitter?: number;
  /** 向后喷射的初速度 */
  readonly kick?: number;
  readonly drag?: number;
  readonly gravity?: number;
  readonly grow?: number;
  readonly opacity?: number;
  readonly seed?: number;
  readonly blur?: number;
};

const TrailInner: React.FC<TrailProps> = ({
  path,
  start = 0,
  end = 60,
  rate = 3,
  kind = "ember",
  colors = DEFAULT_GOLD,
  size = 16,
  life = 22,
  offset = 90,
  jitter = 16,
  kick = 6,
  drag = 0.08,
  gravity = 0,
  grow = 0.3,
  opacity = 1,
  seed = 1,
  blur = 0,
}) => {
  const particles = useMemo(() => {
    const rng = makeRng(seed);
    const list: Particle[] = [];
    const step = 1 / Math.max(0.1, rate);
    for (let f = start; f < end; f += step) {
      const pose = path(f);
      const dx = Math.cos(pose.angle);
      const dy = Math.sin(pose.angle);
      const side = rng.range(-jitter / 2, jitter / 2);
      const v = kick * rng.range(0.5, 1.3);
      const fan = rng.range(-0.22, 0.22);
      list.push(
        makeParticle(rng, kind, rng.pick(colors), {
          born: f,
          life: life * rng.range(0.6, 1.25),
          x: pose.x - dx * offset - dy * side,
          y: pose.y - dy * offset + dx * side,
          vx: -Math.cos(pose.angle + fan) * v,
          vy: -Math.sin(pose.angle + fan) * v,
          size: size * rng.range(0.5, 1.25),
          drag,
          gravity,
          grow,
          alpha: opacity,
          fadeIn: 1,
          fadeOut: 0.6,
        }),
      );
    }
    return list;
  }, [colors, drag, end, gravity, grow, jitter, kick, kind, life, offset, opacity, path, rate, seed, size, start]);
  const draw = useParticleDraw(particles, 0, 0);
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Trail = Interactive.create({
  Component: TrailInner,
  layout: "absolute-fill",
  schema: {
    start: field.num("开始帧", 0, 0, 300),
    end: field.num("结束帧", 60, 0, 300),
    rate: field.num("每帧粒子数", 3, 0.1, 20, 0.1),
    kind: field.sprite("ember"),
    colors: field.colors("颜色", DEFAULT_GOLD),
    size: field.num("大小", 16, 1, 160),
    life: field.num("寿命（帧）", 22, 2, 120),
    offset: field.num("喷口后移", 90, -300, 300),
    jitter: field.num("喷口宽度", 16, 0, 200),
    kick: field.num("喷射速度", 6, 0, 40, 0.5),
    drag: field.num("阻力", 0.08, 0, 0.4, 0.005),
    gravity: field.num("重力", 0, -1, 1, 0.01),
    grow: field.num("末尾尺寸倍率", 0.3, 0, 6, 0.05),
    opacity: field.num("不透明度", 1, 0, 1, 0.01),
    seed: field.num("随机种子", 1, 0, 9999),
    blur: field.num("虚化", 0, 0, 20, 0.5),
  } as const satisfies InteractivitySchema,
});

type RibbonProps = {
  readonly path: PathFn;
  /** 光带回溯的帧数（越大尾巴越长） */
  readonly length?: number;
  readonly thickness?: number;
  readonly color?: string;
  readonly core?: string;
  readonly offset?: number;
  /** 气流向后喷出的速度 px/帧：决定悬停时火焰的长度 */
  readonly kick?: number;
  readonly intensity?: number;
  readonly blur?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
};

const RibbonInner: React.FC<RibbonProps> = ({
  path,
  length = 16,
  thickness = 46,
  color = "#58d8ff",
  core = "#ffffff",
  offset = 80,
  kick = 0,
  intensity = 0.9,
  blur = 3,
  fadeIn = 4,
  fadeOut = 8,
}) => {
  const { durationInFrames } = useVideoConfig();
  const draw = useCallback<Draw>(
    (ctx, frame) => {
      const master =
        envelope(frame, durationInFrames, fadeIn, fadeOut) * intensity;
      if (master <= 0.003) return;
      // 沿轨迹回溯采样出一条中线。每个采样点是“age 帧之前从喷口喷出、
      // 之后一直向后飞”的气流位置，所以悬停不动时也有一段火焰，飞行时自然拉长。
      const steps = 24;
      const flicker =
        0.86 + 0.09 * Math.sin(frame * 1.9) + 0.05 * Math.sin(frame * 3.7 + 1);
      const pts: { px: number; py: number }[] = [];
      for (let s = 0; s <= steps; s++) {
        const age = (length * s) / steps;
        const f = frame - age;
        if (f < 0) break;
        const pose = path(f);
        const back = offset + kick * age * flicker;
        pts.push({
          px: pose.x - Math.cos(pose.angle) * back,
          py: pose.y - Math.sin(pose.angle) * back,
        });
      }
      if (pts.length < 3) return;
      const head = pts[0];
      const tail = pts[pts.length - 1];
      if (Math.hypot(head.px - tail.px, head.py - tail.py) < 2) return;

      // 把中线向两侧撑开成一条头宽尾尖的光带，整体一次填充，避免分段描边的接缝亮斑
      const ribbon = (half: number, tint: string, alpha: number) => {
        const left: { px: number; py: number }[] = [];
        const right: { px: number; py: number }[] = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[Math.max(0, i - 1)];
          const b = pts[Math.min(pts.length - 1, i + 1)];
          const tx = a.px - b.px;
          const ty = a.py - b.py;
          const len = Math.hypot(tx, ty) || 1;
          const k = 1 - i / (pts.length - 1);
          const h = half * Math.pow(k, 0.7);
          left.push({
            px: pts[i].px - (ty / len) * h,
            py: pts[i].py + (tx / len) * h,
          });
          right.push({
            px: pts[i].px + (ty / len) * h,
            py: pts[i].py - (tx / len) * h,
          });
        }
        const g = ctx.createLinearGradient(head.px, head.py, tail.px, tail.py);
        g.addColorStop(0, rgba(tint, alpha));
        g.addColorStop(0.35, rgba(tint, alpha * 0.6));
        g.addColorStop(1, rgba(tint, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(left[0].px, left[0].py);
        for (let i = 1; i < left.length; i++) {
          ctx.lineTo(left[i].px, left[i].py);
        }
        for (let i = right.length - 1; i >= 0; i--) {
          ctx.lineTo(right[i].px, right[i].py);
        }
        ctx.closePath();
        ctx.fill();
      };

      ctx.globalCompositeOperation = "lighter";
      // 由宽到窄叠加多层，横截面近似高斯分布：边缘柔和、越靠中心越亮，最后压一道白芯
      const layers = 6;
      for (let k = 0; k < layers; k++) {
        const w = 1 - k / layers;
        ribbon((thickness / 2) * w, color, master * 0.2);
      }
      ribbon(thickness * 0.13, core, master * 0.95);
      ctx.globalCompositeOperation = "source-over";
    },
    [color, core, durationInFrames, fadeIn, fadeOut, intensity, kick, length, offset, path, thickness],
  );
  return <FrameCanvas draw={draw} blur={blur} />;
};

export const Ribbon = Interactive.create({
  Component: RibbonInner,
  layout: "absolute-fill",
  schema: {
    length: field.num("尾巴长度（帧）", 16, 1, 90),
    thickness: field.num("宽度", 46, 2, 300),
    color: field.color("辉光颜色", "#58d8ff"),
    core: field.color("亮芯颜色", "#ffffff"),
    offset: field.num("起点后移", 80, -300, 300),
    kick: field.num("喷射速度", 0, 0, 60, 0.5),
    intensity: field.num("亮度", 0.9, 0, 1, 0.01),
    blur: field.num("虚化", 3, 0, 30, 0.5),
    ...field.fades(4, 8),
  } as const satisfies InteractivitySchema,
});
