import { rgba, shade } from "./color";
import { TAU } from "./math";

/**
 * Canvas 2D 粒子贴图。全部以原点为中心绘制，size 为名义直径；
 * 位移、旋转、整体透明度由调用方（particles.ts）事先设置好。
 */
export type SpriteKind =
  | "glow"
  | "spark"
  | "star"
  | "ember"
  | "heart"
  | "petal"
  | "blossom"
  | "leaf"
  | "confetti"
  | "sprinkle"
  | "flake"
  | "bubble"
  | "shard"
  | "drop"
  | "smoke";

type Ctx = CanvasRenderingContext2D;

/** 发光类粒子用加色混合互相叠亮，实体类粒子正常覆盖。 */
export const isAdditive = (kind: SpriteKind) =>
  kind === "glow" || kind === "spark" || kind === "star" || kind === "ember";

export const drawGlow = (
  ctx: Ctx,
  radius: number,
  color: string,
  core: string,
) => {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, rgba(core, 1));
  g.addColorStop(0.16, rgba(core, 0.82));
  g.addColorStop(0.42, rgba(color, 0.4));
  g.addColorStop(0.72, rgba(color, 0.1));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
};

/** 十字星芒：两道压扁的光晕交叉，再叠一个亮核。 */
export const drawStar = (
  ctx: Ctx,
  size: number,
  color: string,
  core: string,
) => {
  const r = size / 2;
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.scale(1, 0.1);
    drawGlow(ctx, r, color, core);
    ctx.restore();
  }
  drawGlow(ctx, r * 0.36, color, core);
};

const softHighlight = (
  ctx: Ctx,
  x: number,
  y: number,
  radius: number,
  angle: number,
  alpha: number,
) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1, 0.55);
  const h = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  h.addColorStop(0, `rgba(255,255,255,${alpha})`);
  h.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = h;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
};

const drawHeart = (ctx: Ctx, s: number, color: string, color2: string) => {
  ctx.beginPath();
  ctx.moveTo(0, 0.42 * s);
  ctx.bezierCurveTo(
    -0.62 * s,
    0.02 * s,
    -0.52 * s,
    -0.52 * s,
    -0.24 * s,
    -0.44 * s,
  );
  ctx.bezierCurveTo(-0.1 * s, -0.4 * s, -0.02 * s, -0.3 * s, 0, -0.18 * s);
  ctx.bezierCurveTo(0.02 * s, -0.3 * s, 0.1 * s, -0.4 * s, 0.24 * s, -0.44 * s);
  ctx.bezierCurveTo(0.52 * s, -0.52 * s, 0.62 * s, 0.02 * s, 0, 0.42 * s);
  ctx.closePath();
  const g = ctx.createLinearGradient(-0.4 * s, -0.45 * s, 0.3 * s, 0.4 * s);
  g.addColorStop(0, shade(color, 0.45));
  g.addColorStop(0.45, color);
  g.addColorStop(1, color2);
  ctx.shadowColor = rgba(color, 0.7);
  ctx.shadowBlur = s * 0.4;
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  softHighlight(ctx, -0.2 * s, -0.22 * s, 0.16 * s, -0.6, 0.85);
};

const drawPetal = (
  ctx: Ctx,
  s: number,
  color: string,
  color2: string,
  flip: number,
) => {
  const f = Math.cos(flip);
  ctx.scale(Math.max(0.18, Math.abs(f)), 1);
  ctx.beginPath();
  ctx.moveTo(0, -0.5 * s);
  ctx.bezierCurveTo(0.44 * s, -0.42 * s, 0.5 * s, 0.2 * s, 0.09 * s, 0.5 * s);
  ctx.quadraticCurveTo(0, 0.38 * s, -0.09 * s, 0.5 * s);
  ctx.bezierCurveTo(-0.5 * s, 0.2 * s, -0.44 * s, -0.42 * s, 0, -0.5 * s);
  ctx.closePath();
  const g = ctx.createRadialGradient(0, -0.12 * s, 0.02 * s, 0, 0, 0.62 * s);
  g.addColorStop(0, shade(color, f >= 0 ? 0.4 : 0.12));
  g.addColorStop(0.55, f >= 0 ? color : color2);
  g.addColorStop(1, color2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(shade(color, 0.55), 0.32);
  ctx.lineWidth = Math.max(0.6, s * 0.03);
  ctx.beginPath();
  ctx.moveTo(0, -0.36 * s);
  ctx.quadraticCurveTo(0.03 * s, 0, 0, 0.34 * s);
  ctx.stroke();
};

const drawBlossom = (
  ctx: Ctx,
  s: number,
  color: string,
  color2: string,
  flip: number,
) => {
  ctx.scale(1, Math.max(0.35, Math.abs(Math.cos(flip))));
  const pr = s * 0.27;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 5);
    ctx.translate(0, -s * 0.24);
    ctx.beginPath();
    ctx.moveTo(0, pr);
    ctx.bezierCurveTo(
      pr * 1.05,
      pr * 0.5,
      pr * 0.9,
      -pr * 0.9,
      pr * 0.16,
      -pr * 0.95,
    );
    ctx.quadraticCurveTo(0, -pr * 0.7, -pr * 0.16, -pr * 0.95);
    ctx.bezierCurveTo(-pr * 0.9, -pr * 0.9, -pr * 1.05, pr * 0.5, 0, pr);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, pr, 0, -pr);
    g.addColorStop(0, color2);
    g.addColorStop(0.5, color);
    g.addColorStop(1, shade(color, 0.6));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  const c = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.13);
  c.addColorStop(0, "#fff7c2");
  c.addColorStop(0.6, "#ffd24d");
  c.addColorStop(1, "rgba(255,170,60,0)");
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.13, 0, TAU);
  ctx.fill();
};

const drawLeaf = (
  ctx: Ctx,
  s: number,
  color: string,
  color2: string,
  flip: number,
) => {
  ctx.scale(Math.max(0.2, Math.abs(Math.cos(flip))), 1);
  ctx.beginPath();
  ctx.moveTo(0, -0.5 * s);
  ctx.quadraticCurveTo(0.27 * s, -0.05 * s, 0, 0.5 * s);
  ctx.quadraticCurveTo(-0.27 * s, -0.05 * s, 0, -0.5 * s);
  ctx.closePath();
  const g = ctx.createLinearGradient(-0.2 * s, 0, 0.2 * s, 0);
  g.addColorStop(0, shade(color, 0.3));
  g.addColorStop(0.5, color);
  g.addColorStop(1, color2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(shade(color, 0.65), 0.5);
  ctx.lineWidth = Math.max(0.6, s * 0.025);
  ctx.beginPath();
  ctx.moveTo(0, -0.42 * s);
  ctx.lineTo(0, 0.42 * s);
  ctx.stroke();
};

const drawConfetti = (
  ctx: Ctx,
  s: number,
  color: string,
  color2: string,
  flip: number,
) => {
  const f = Math.cos(flip);
  const w = s;
  const h = s * 0.6;
  ctx.scale(1, Math.max(0.14, Math.abs(f)));
  ctx.fillStyle = f >= 0 ? color : color2;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(2, h * 0.2));
  ctx.fill();
  if (f > 0.55) {
    // 纸片正对镜头的一瞬反光
    ctx.fillStyle = `rgba(255,255,255,${((f - 0.55) * 0.95).toFixed(3)})`;
    ctx.fill();
  }
};

const drawSprinkle = (ctx: Ctx, s: number, color: string) => {
  const w = s;
  const h = Math.max(2, s * 0.34);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.roundRect(
    -w / 2 + h * 0.3,
    -h / 2 + h * 0.14,
    w - h * 0.6,
    h * 0.28,
    h * 0.14,
  );
  ctx.fill();
};

const drawFlake = (
  ctx: Ctx,
  s: number,
  color: string,
  color2: string,
  flip: number,
) => {
  const f = Math.abs(Math.cos(flip));
  const r = s / 2;
  ctx.save();
  ctx.scale(1, Math.max(0.12, f));
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, shade(color, 0.6));
  g.addColorStop(0.5, color);
  g.addColorStop(1, color2);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (f > 0.88) {
    // 金箔翻到正面时闪一下
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * (f - 0.88) * 8;
    ctx.globalCompositeOperation = "lighter";
    drawStar(ctx, s * 2.6, color, "#ffffff");
    ctx.globalAlpha = base;
  }
};

const drawBubble = (ctx: Ctx, s: number, color: string, color2: string) => {
  const r = s / 2;
  const g = ctx.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.1, 0, 0, r);
  g.addColorStop(0, rgba(color, 0.02));
  g.addColorStop(0.62, rgba(color, 0.08));
  g.addColorStop(0.86, rgba(color, 0.34));
  g.addColorStop(0.96, rgba(color2, 0.78));
  g.addColorStop(1, rgba(color2, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  softHighlight(ctx, -r * 0.38, -r * 0.42, r * 0.3, -0.7, 0.95);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = Math.max(0.8, r * 0.07);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.74, 0.5, 1.25);
  ctx.stroke();
};

const drawShard = (ctx: Ctx, s: number, color: string, color2: string) => {
  const h = s / 2;
  const w = s * 0.3;
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, h);
    ctx.lineTo(-w, 0);
    ctx.closePath();
  };
  const facet = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    fill: string,
  ) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fill();
  };
  outline();
  ctx.fillStyle = color;
  ctx.fill();
  facet(0, -h, w, 0, shade(color, 0.38));
  facet(w, 0, 0, h, color2);
  facet(-w, 0, 0, -h, shade(color, 0.78));
  outline();
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = Math.max(0.6, s * 0.03);
  ctx.stroke();
};

const drawDrop = (ctx: Ctx, s: number, color: string, color2: string) => {
  ctx.beginPath();
  ctx.moveTo(0, -0.5 * s);
  ctx.bezierCurveTo(0.36 * s, 0, 0.3 * s, 0.5 * s, 0, 0.5 * s);
  ctx.bezierCurveTo(-0.3 * s, 0.5 * s, -0.36 * s, 0, 0, -0.5 * s);
  ctx.closePath();
  const g = ctx.createLinearGradient(-0.2 * s, -0.4 * s, 0.2 * s, 0.5 * s);
  g.addColorStop(0, shade(color, 0.75));
  g.addColorStop(0.5, color);
  g.addColorStop(1, color2);
  ctx.shadowColor = rgba(color, 0.6);
  ctx.shadowBlur = s * 0.3;
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  softHighlight(ctx, -0.08 * s, 0.12 * s, 0.1 * s, -0.4, 0.9);
};

const drawSmoke = (ctx: Ctx, s: number, color: string) => {
  const r = s / 2;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(color, 0.55));
  g.addColorStop(0.5, rgba(color, 0.26));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
};

export const drawSprite = (
  ctx: Ctx,
  kind: SpriteKind,
  size: number,
  color: string,
  color2: string,
  flip: number,
) => {
  switch (kind) {
    case "glow":
    case "spark":
    case "ember":
      drawGlow(ctx, size / 2, color, color2);
      return;
    case "star":
      drawStar(ctx, size, color, color2);
      return;
    case "heart":
      drawHeart(ctx, size, color, color2);
      return;
    case "petal":
      drawPetal(ctx, size, color, color2, flip);
      return;
    case "blossom":
      drawBlossom(ctx, size, color, color2, flip);
      return;
    case "leaf":
      drawLeaf(ctx, size, color, color2, flip);
      return;
    case "confetti":
      drawConfetti(ctx, size, color, color2, flip);
      return;
    case "sprinkle":
      drawSprinkle(ctx, size, color);
      return;
    case "flake":
      drawFlake(ctx, size, color, color2, flip);
      return;
    case "bubble":
      drawBubble(ctx, size, color, color2);
      return;
    case "shard":
      drawShard(ctx, size, color, color2);
      return;
    case "drop":
      drawDrop(ctx, size, color, color2);
      return;
    case "smoke":
      drawSmoke(ctx, size, color);
      return;
  }
};
