import React, { useLayoutEffect, useRef } from "react";
import { useCurrentFrame } from "remotion";
import { STAGE_H, STAGE_W } from "../stage";

export type Draw = (ctx: CanvasRenderingContext2D, frame: number) => void;

/**
 * 逐帧重绘的全幅画布。绘制函数只依赖当前帧号，在 useLayoutEffect 里同步完成，
 * 所以 Remotion 截取这一帧时画面一定已经画好。
 */
export const FrameCanvas: React.FC<{
  readonly draw: Draw;
  /** 整层景深虚化（px），用来区分远景/近景粒子 */
  readonly blur?: number;
}> = ({ draw, blur = 0 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();

  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    draw(ctx, frame);
  }, [draw, frame]);

  return (
    <canvas
      ref={ref}
      width={STAGE_W}
      height={STAGE_H}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: STAGE_W,
        height: STAGE_H,
        filter: blur > 0 ? `blur(${blur}px)` : undefined,
      }}
    />
  );
};
