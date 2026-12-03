import { clamp, easeInOutSine, easeOutCubic, easeOutQuint, lerp, smooth, spring } from "./math";

/**
 * 礼物主体入场、节拍律动与退场的通用纯函数，保证全帧区间无突变且完全确定性。
 */

/** 礼物主体显隐包络：前 fadeIn 帧渐显，最后 fadeOut 帧渐隐。 */
export const artAlpha = (
  frame: number,
  duration: number,
  fadeIn = 6,
  fadeOut = 14,
) => {
  const a = fadeIn <= 0 ? 1 : smooth(frame / fadeIn);
  const b = fadeOut <= 0 ? 1 : smooth((duration - frame) / fadeOut);
  return clamp(a * b);
};

/** 弹跳入场缩放：0 -> fromScale 起步，经 spring 弹性定格至 1。 */
export const popInScale = (
  frame: number,
  startFrame = 0,
  settleFrames = 22,
  fromScale = 0.25,
  overshoot = 0.18,
) => {
  if (frame <= startFrame) return fromScale;
  const s = spring(frame - startFrame, settleFrames, overshoot);
  return lerp(fromScale, 1, s);
};

/** 在指定多个冲击帧产生短促心跳 / 咆哮 / 鼓点膨胀脉冲（返回额外缩放增益）。 */
export const pulseBeats = (
  frame: number,
  beats: readonly number[],
  boost = 0.12,
  attackFrames = 3,
  decayFrames = 14,
) => {
  let gain = 0;
  for (let i = 0; i < beats.length; i++) {
    const dt = frame - beats[i];
    if (dt < 0 || dt > attackFrames + decayFrames) continue;
    const wave =
      dt < attackFrames
        ? easeOutCubic(dt / attackFrames)
        : 1 - easeOutCubic((dt - attackFrames) / decayFrames);
    gain = Math.max(gain, wave * boost);
  }
  return gain;
};

/** 在重击/鼓点瞬间输出衰减微震偏移（px），增强打击震撼感。 */
export const impactShake = (
  frame: number,
  beats: readonly number[],
  amp = 10,
  decayFrames = 12,
) => {
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < beats.length; i++) {
    const dt = frame - beats[i];
    if (dt < 0 || dt >= decayFrames) continue;
    const env = Math.pow(1 - dt / decayFrames, 2) * amp;
    sx += Math.sin(dt * 2.9 + i * 1.7) * env;
    sy += Math.cos(dt * 3.5 + i * 2.3) * env * 0.72;
  }
  return { x: sx, y: sy };
};

/** 从上方或下方平滑进入舞台中心，末尾带轻微上浮淡出偏移。 */
export const slideArriveY = (
  frame: number,
  duration: number,
  fromOffset: number,
  arriveFrames = 22,
  exitOffset = -28,
  exitFrames = 14,
) => {
  const enterT = easeOutQuint(clamp(frame / Math.max(1, arriveFrames)));
  const yEnter = lerp(fromOffset, 0, enterT);
  const exitStart = duration - exitFrames;
  const exitT =
    frame > exitStart ? easeInOutSine((frame - exitStart) / exitFrames) : 0;
  return yEnter + exitOffset * exitT;
};
