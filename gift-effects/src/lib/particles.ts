import { rgba, shade } from "./color";
import { clamp, easeOutCubic, lerp, TAU } from "./math";
import type { Rng } from "./rng";
import { drawSprite, isAdditive, type SpriteKind } from "./sprites";

/** 绕礼物本体旋转的轨道（按椭圆压扁，模拟俯视的环绕感）。 */
export type Orbit = {
  readonly cx: number;
  readonly cy: number;
  /** 起止半径 px */
  readonly r0: number;
  readonly r1: number;
  /** 椭圆纵向压扁比例 0..1 */
  readonly tilt: number;
  /** 初始角度 rad */
  readonly theta: number;
  /** 角速度 rad/帧 */
  readonly omega: number;
  /** 每帧纵向漂移 px */
  readonly rise: number;
};

export type Particle = {
  /** 出生帧（相对图层） */
  readonly born: number;
  /** 寿命（帧） */
  readonly life: number;
  readonly x: number;
  readonly y: number;
  /** 初速度 px/帧 */
  readonly vx: number;
  readonly vy: number;
  /** 空气阻力系数（0 为无阻力，越大减速越快） */
  readonly drag: number;
  /** 重力 px/帧² */
  readonly gravity: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly swayPhase: number;
  readonly size: number;
  /** 寿命结束时的尺寸倍率 */
  readonly grow: number;
  /** 0..1：尺寸随寿命“鼓起再收回”的程度（星光闪现用） */
  readonly pop: number;
  readonly rot: number;
  readonly spin: number;
  /** 纸片/花瓣的三维翻转相位与速度 */
  readonly flip: number;
  readonly flipSpeed: number;
  readonly kind: SpriteKind;
  readonly color: string;
  readonly color2: string;
  readonly alpha: number;
  /** 淡入帧数 */
  readonly fadeIn: number;
  /** 寿命末尾用于淡出的比例 0..1 */
  readonly fadeOut: number;
  /** 拖尾长度（帧），仅 spark 使用 */
  readonly trail: number;
  /** 闪烁强度 0..1 */
  readonly twinkle: number;
  readonly seed: number;
  readonly orbit: Orbit | null;
};

type ParticleSeed = Pick<
  Particle,
  "born" | "life" | "x" | "y" | "vx" | "vy" | "size"
>;

/** 按粒子类型补齐翻转、摇摆、拖尾等“手感”参数，各特效图层只需描述怎么发射。 */
export const makeParticle = (
  rng: Rng,
  kind: SpriteKind,
  color: string,
  base: ParticleSeed & Partial<Particle>,
): Particle => {
  const common = {
    drag: 0,
    gravity: 0,
    swayAmp: 0,
    swayFreq: 0,
    swayPhase: rng.range(0, TAU),
    grow: 1,
    pop: 0,
    rot: rng.range(0, TAU),
    spin: 0,
    flip: rng.range(0, TAU),
    flipSpeed: 0,
    kind,
    color,
    color2: shade(color, -0.3),
    alpha: 1,
    fadeIn: 2,
    fadeOut: 0.35,
    trail: 0,
    twinkle: 0,
    seed: rng.next(),
    orbit: null,
  };
  let tuned: Partial<Particle> = {};
  switch (kind) {
    case "spark":
      tuned = {
        rot: 0,
        color2: "#ffffff",
        trail: rng.range(3, 6),
        twinkle: 0.25,
      };
      break;
    case "glow":
    case "ember":
      tuned = { rot: 0, color2: shade(color, 0.7), twinkle: 0.35 };
      break;
    case "star":
      tuned = {
        rot: rng.next() < 0.3 ? Math.PI / 4 : 0,
        spin: rng.range(-0.03, 0.03),
        color2: "#ffffff",
        twinkle: 0.55,
      };
      break;
    case "heart":
      tuned = {
        rot: rng.range(-0.35, 0.35),
        spin: rng.range(-0.012, 0.012),
        color2: shade(color, -0.22),
      };
      break;
    case "petal":
      tuned = {
        flipSpeed: rng.range(0.08, 0.22) * rng.sign(),
        spin: rng.range(-0.06, 0.06),
      };
      break;
    case "blossom":
      tuned = {
        flipSpeed: rng.range(0.04, 0.12),
        spin: rng.range(-0.08, 0.08),
        color2: shade(color, -0.18),
      };
      break;
    case "leaf":
      tuned = {
        flipSpeed: rng.range(0.06, 0.16),
        spin: rng.range(-0.05, 0.05),
      };
      break;
    case "confetti":
      tuned = {
        flipSpeed: rng.range(0.2, 0.5) * rng.sign(),
        spin: rng.range(-0.15, 0.15),
        color2: shade(color, -0.35),
      };
      break;
    case "sprinkle":
      tuned = { spin: rng.range(-0.2, 0.2), color2: color };
      break;
    case "flake":
      tuned = {
        flipSpeed: rng.range(0.15, 0.4),
        spin: rng.range(-0.1, 0.1),
      };
      break;
    case "bubble":
      tuned = { rot: 0, color2: "#ffffff" };
      break;
    case "shard":
      tuned = { spin: rng.range(-0.1, 0.1), color2: shade(color, -0.35) };
      break;
    case "drop":
      tuned = { rot: 0, color2: shade(color, -0.25) };
      break;
    case "smoke":
      tuned = {
        spin: rng.range(-0.01, 0.01),
        color2: color,
        grow: 2.2,
        fadeIn: 4,
        fadeOut: 0.7,
      };
      break;
  }
  return { ...common, ...tuned, ...base };
};

/** 闭式解轨迹：任意帧都能直接算出位置，保证乱序渲染结果一致。 */
export const particleAt = (p: Particle, age: number) => {
  if (p.orbit) {
    const o = p.orbit;
    const r = lerp(o.r0, o.r1, easeOutCubic(age / p.life));
    const theta = o.theta + o.omega * age;
    return {
      x: o.cx + Math.cos(theta) * r,
      y: o.cy + Math.sin(theta) * r * o.tilt + o.rise * age,
      z: Math.sin(theta),
    };
  }
  const k = p.drag;
  let dx: number;
  let dy: number;
  if (k > 0.0001) {
    const e = 1 - Math.exp(-k * age);
    dx = (p.vx * e) / k;
    dy = (p.vy * e) / k + p.gravity * (age / k - e / (k * k));
  } else {
    dx = p.vx * age;
    dy = p.vy * age + 0.5 * p.gravity * age * age;
  }
  const sway =
    p.swayAmp === 0
      ? 0
      : p.swayAmp *
        Math.sin(p.swayFreq * age + p.swayPhase) *
        clamp(age / 12);
  return { x: p.x + dx + sway, y: p.y + dy, z: 0 };
};

export type ParticleSide = "all" | "back" | "front";

export const renderParticles = (
  ctx: CanvasRenderingContext2D,
  particles: readonly Particle[],
  frame: number,
  master = 1,
  side: ParticleSide = "all",
) => {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const age = frame - p.born;
    if (age < 0 || age >= p.life) continue;
    const t = age / p.life;
    const fadeIn = p.fadeIn > 0 ? clamp((age + 1) / p.fadeIn) : 1;
    const fadeOut = p.fadeOut > 0 ? clamp((1 - t) / p.fadeOut) : 1;
    let alpha = p.alpha * fadeIn * fadeOut * master;
    if (p.twinkle > 0) {
      alpha *=
        1 - p.twinkle * (0.5 + 0.5 * Math.sin(age * 0.9 + p.seed * 40));
    }
    if (alpha <= 0.004) continue;

    const pos = particleAt(p, age);
    if (p.orbit) {
      if (side === "back" && pos.z >= 0) continue;
      if (side === "front" && pos.z < 0) continue;
      alpha *= 0.72 + 0.28 * pos.z;
    }
    const size =
      p.size *
      lerp(1, p.grow, t) *
      (p.pop > 0 ? lerp(1, Math.sin(Math.PI * t), p.pop) : 1) *
      (p.orbit ? 1 + 0.3 * pos.z : 1);

    ctx.globalCompositeOperation = isAdditive(p.kind)
      ? "lighter"
      : "source-over";

    if (p.kind === "spark" && p.trail > 0) {
      // 拖尾：沿轨迹回溯采样，线宽与亮度逐段收窄
      const segments = 5;
      let prev = pos;
      ctx.lineCap = "round";
      for (let s = 1; s <= segments; s++) {
        const past = age - (p.trail * s) / segments;
        if (past < 0) break;
        const q = particleAt(p, past);
        const f = 1 - s / (segments + 1);
        ctx.strokeStyle = rgba(p.color, alpha * f * f);
        ctx.lineWidth = Math.max(0.6, size * 0.5 * f);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
        prev = q;
      }
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(p.rot + p.spin * age);
    ctx.globalAlpha = alpha;
    drawSprite(
      ctx,
      p.kind,
      p.kind === "spark" ? size * 1.7 : size,
      p.color,
      p.color2,
      p.flip + p.flipSpeed * age,
    );
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
};
