import type { InteractivitySchemaField } from "remotion";
import type { SpriteKind } from "../lib/sprites";

/**
 * Studio 右侧面板的控件描述。每个特效图层把自己的参数登记成 schema，
 * 这样在 Remotion Studio 里选中图层就能直接拖滑块调参，改动会写回源码。
 */
export const num = (
  description: string,
  fallback: number,
  min: number,
  max: number,
  step = 1,
) =>
  ({
    type: "number",
    default: fallback,
    min,
    max,
    step,
    description,
    hiddenFromList: false,
  }) as const satisfies InteractivitySchemaField;

export const color = (description: string, fallback: string) =>
  ({
    type: "color",
    default: fallback,
    description,
  }) as const satisfies InteractivitySchemaField;

export const colors = (description: string, fallback: readonly string[]) =>
  ({
    type: "array",
    item: { type: "color" },
    default: fallback,
    minLength: 1,
    newItemDefault: "#ffffff",
    description,
    keyframable: false,
  }) as const satisfies InteractivitySchemaField;

const SPRITE_VARIANTS: Record<SpriteKind, Record<string, never>> = {
  glow: {},
  spark: {},
  star: {},
  ember: {},
  heart: {},
  petal: {},
  blossom: {},
  leaf: {},
  confetti: {},
  sprinkle: {},
  flake: {},
  bubble: {},
  shard: {},
  drop: {},
  smoke: {},
};

export const sprite = (fallback: SpriteKind) =>
  ({
    type: "enum",
    default: fallback,
    description: "粒子形状",
    variants: SPRITE_VARIANTS,
  }) as const satisfies InteractivitySchemaField;

/** 所有图层共用的淡入淡出帧数。 */
export const fades = (fadeIn: number, fadeOut: number) => ({
  fadeIn: num("淡入帧数", fadeIn, 0, 60),
  fadeOut: num("淡出帧数", fadeOut, 0, 60),
});
