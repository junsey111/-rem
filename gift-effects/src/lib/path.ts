export type Vec = { readonly x: number; readonly y: number };

/** 二次贝塞尔曲线上的点。t 可以略超出 0..1，用于“冲过头再收回”的回弹。 */
export const bezier2 = (p0: Vec, p1: Vec, p2: Vec, t: number): Vec => {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
};

/** 曲线在 t 处的切线方向（弧度）。用切线而不是实际速度，回弹倒退时朝向不会翻转。 */
export const bezier2Angle = (p0: Vec, p1: Vec, p2: Vec, t: number) => {
  const u = 1 - t;
  const dx = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
  const dy = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
  return Math.atan2(dy, dx);
};
