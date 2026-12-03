/**
 * 确定性伪随机数。Remotion 并行、乱序渲染各帧，粒子必须只由 (seed, frame) 决定，
 * 所以这里不用 Math.random()，也不做逐帧累积模拟。
 */
export type Rng = {
  /** [0, 1) */
  next: () => number;
  range: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  /** -1 或 1 */
  sign: () => number;
};

export const makeRng = (seed: number): Rng => {
  let state = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  const next = () => {
    // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    pick: (items) => items[Math.floor(next() * items.length) % items.length],
    sign: () => (next() < 0.5 ? -1 : 1),
  };
};
