export const clamp = (v: number, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, v));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0..1 的平滑阶跃（两端导数为 0），用于所有淡入淡出，避免线性渐变的生硬感。 */
export const smooth = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

export const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp(t), 5);

export const easeOutExpo = (t: number) =>
  t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t));

export const easeInCubic = (t: number) => Math.pow(clamp(t), 3);

export const easeInOutSine = (t: number) =>
  -(Math.cos(Math.PI * clamp(t)) - 1) / 2;

/** 带回弹的缓出：先冲过头再收回，t=1 时回到 1。s 越大冲得越多。 */
export const easeOutBack = (t: number, s = 1.15) => {
  const u = clamp(t) - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};

/**
 * 阻尼弹簧 0 → 1：起步平滑，冲过目标后带衰减回弹，约 frames 帧后稳定。
 * overshoot 为第一次冲过头的比例（0.16 即超出 16%）。
 */
export const spring = (frame: number, frames: number, overshoot = 0.16) => {
  if (frame <= 0) return 0;
  const t = frame / frames;
  const d = 6;
  const w =
    overshoot <= 0.001 ? 0.0001 : (-d * Math.PI) / Math.log(overshoot);
  return 1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t));
};

/**
 * 图层透明度包络：前 fadeIn 帧淡入，最后 fadeOut 帧淡出。
 * duration 取自 useVideoConfig().durationInFrames（在 Sequence 内即该图层自身的时长）。
 */
export const envelope = (
  frame: number,
  duration: number,
  fadeIn: number,
  fadeOut: number,
) => {
  const a = fadeIn <= 0 ? 1 : smooth(frame / fadeIn);
  const b = fadeOut <= 0 ? 1 : smooth((duration - frame) / fadeOut);
  return clamp(a * b);
};

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
