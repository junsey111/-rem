/**
 * 礼物特效画布约定。
 *
 * 画布 720×1440（1:2）。App 端按 CENTER_CROP 铺满屏幕：9:16 屏上下各裁约 80px，
 * 9:20 屏左右各裁约 36px，所以关键内容放在 x∈[60,660]、y∈[110,1330] 以内。
 * Root.tsx 里每个 <Composition> 的宽高帧率按 Studio 的要求写成字面量，需与这里保持一致。
 */
export const STAGE_W = 720;
export const STAGE_H = 1440;

/** 主礼物舞台中心：画面偏上，避开底部评论区和左下角送礼横幅。 */
export const CX = 360;
export const CY = 540;
