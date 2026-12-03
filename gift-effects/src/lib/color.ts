import { clamp } from "./math";

type Rgb = readonly [number, number, number, number];

const cache = new Map<string, Rgb>();

/** 解析 #rgb / #rrggbb / #rrggbbaa / rgb() / rgba()；Studio 的取色器可能回写其中任意一种。 */
export const parseColor = (input: string): Rgb => {
  const hit = cache.get(input);
  if (hit) return hit;
  const value = input.trim().toLowerCase();
  let out: Rgb = [255, 255, 255, 1];
  if (value.charAt(0) === "#") {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const n = hex.split("").map((ch) => parseInt(ch + ch, 16));
      out = [n[0], n[1], n[2], hex.length === 4 ? n[3] / 255 : 1];
    } else if (hex.length === 6 || hex.length === 8) {
      out = [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      ];
    }
  } else {
    const match = value.match(/rgba?\(([^)]+)\)/);
    if (match) {
      const parts = match[1].split(/[\s,/]+/).filter((p) => p.length > 0);
      const alpha = parts.length > 3 ? parseFloat(parts[3]) : 1;
      out = [
        parseFloat(parts[0]),
        parseFloat(parts[1]),
        parseFloat(parts[2]),
        parts.length > 3 && parts[3].indexOf("%") >= 0 ? alpha / 100 : alpha,
      ];
    }
  }
  cache.set(input, out);
  return out;
};

export const rgba = (color: string, alpha: number) => {
  const [r, g, b, a] = parseColor(color);
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${(
    clamp(alpha) * a
  ).toFixed(4)})`;
};

/** t>0 向白色提亮，t<0 向黑色压暗。 */
export const shade = (color: string, t: number) => {
  const [r, g, b, a] = parseColor(color);
  const target = t >= 0 ? 255 : 0;
  const k = clamp(Math.abs(t));
  const mix = (c: number) => Math.round(c + (target - c) * k);
  return `rgba(${mix(r)},${mix(g)},${mix(b)},${a.toFixed(4)})`;
};

export const mixColor = (from: string, to: string, t: number) => {
  const a = parseColor(from);
  const b = parseColor(to);
  const k = clamp(t);
  const mix = (i: 0 | 1 | 2) => Math.round(a[i] + (b[i] - a[i]) * k);
  return `rgba(${mix(0)},${mix(1)},${mix(2)},${(
    a[3] +
    (b[3] - a[3]) * k
  ).toFixed(4)})`;
};
