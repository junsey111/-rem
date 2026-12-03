import React from "react";
import { useCurrentFrame } from "remotion";
import {
  Burst,
  Drift,
  Flash,
  GiftArt,
  Glow,
  LightRays,
  OrbitRing,
  Shockwave,
  Sparkles,
  Stage,
  Swirl,
  Vignette,
  Wash,
} from "../fx";
import { clamp, lerp } from "../lib/math";
import { artAlpha, popInScale } from "../lib/pose";

/*
 * 爱心熊猫（Panda）：
 * 翠竹林间Q弹两连跳跃入场（带可爱落地压缩与左右晃头）→ 爆出翠绿竹叶与粉嫩爱心 → 竹叶旋风萦绕全屏。
 */

const TOTAL = 96;
const SIZE = 340;
const LAND_AT = 20;

const pandaBounce = (frame: number) => {
  // 前20帧做两次萌系小跳跃落地
  if (frame < 10) {
    const t = frame / 10;
    return {
      y: -Math.sin(t * Math.PI) * 58 + lerp(110, 26, t),
      rot: -6 + t * 12,
      sx: 0.94,
      sy: 1.07,
    };
  }
  if (frame < LAND_AT) {
    const t = (frame - 10) / 10;
    return {
      y: -Math.sin(t * Math.PI) * 44 + lerp(26, 0, t),
      rot: 6 - t * 6,
      sx: t > 0.8 ? 1.1 : 0.95,
      sy: t > 0.8 ? 0.91 : 1.06,
    };
  }
  const settle = frame < 28 ? Math.sin(((frame - 20) / 8) * Math.PI) : 0;
  return {
    y: 0,
    rot: Math.sin((frame - 20) * 0.14) * 2.4,
    sx: 1 + settle * 0.09,
    sy: 1 - settle * 0.07,
  };
};

export const Panda: React.FC = () => {
  const frame = useCurrentFrame();
  const baseScale = popInScale(frame, 0, 16, 0.3, 0.18);
  const hop = pandaBounce(frame);
  const opacity = artAlpha(frame, TOTAL, 4, 14);
  const scale = `${(baseScale * hop.sx).toFixed(3)} ${(baseScale * hop.sy).toFixed(3)}`;

  return (
    <Stage>
      <Wash
        name="翠竹萌粉背景幕"
        from={0}
        durationInFrames={TOTAL}
        top="#0b4f3c"
        bottom="#051712"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#041410"
        strength={0.48}
      />
      <Glow
        name="翠竹暖粉背光"
        from={4}
        durationInFrames={86}
        radius={395}
        color="#00e676"
        core="#ffd9ec"
        intensity={0.58}
      />
      <LightRays
        name="竹林晨光放射束"
        from={LAND_AT - 4}
        durationInFrames={72}
        radius={620}
        color="#69f0ae"
        accent="#ff85c0"
        rays={16}
        speed={6}
        intensity={0.48}
        seed={12}
      />
      <OrbitRing
        name="竹翠粉心环 · 后"
        from={LAND_AT}
        durationInFrames={68}
        radius={246}
        tilt={0.3}
        roll={-12}
        color="#00e676"
        core="#ffffff"
        arcs={2}
        speed={7}
        side="back"
      />
      <Swirl
        name="竹叶粉心旋风 · 后"
        from={LAND_AT - 2}
        durationInFrames={72}
        radius={205}
        radiusEnd={250}
        tilt={0.34}
        band={165}
        count={36}
        kind="leaf"
        colors={["#00e676", "#69f0ae", "#a7ffcb", "#ff6eb4"]}
        size={26}
        speed={4.6}
        rise={-0.45}
        side="back"
        seed={22}
      />
      <Flash
        name="落地Q弹闪光"
        from={LAND_AT - 1}
        durationInFrames={14}
        radius={540}
        color="#d9ffea"
        intensity={0.82}
      />
      <Shockwave
        name="萌力波纹 · 翠绿"
        from={LAND_AT}
        durationInFrames={22}
        radius={460}
        color="#00e676"
        thickness={46}
        intensity={0.82}
      />
      <Shockwave
        name="萌力波纹 · 桃粉"
        from={LAND_AT + 4}
        durationInFrames={20}
        radius={390}
        color="#ff6eb4"
        thickness={34}
        intensity={0.7}
      />
      <Burst
        name="竹叶飘飞迸发"
        from={LAND_AT}
        durationInFrames={54}
        count={62}
        kind="leaf"
        colors={["#00e676", "#69f0ae", "#b9f6ca", "#ff80ab"]}
        size={24}
        speed={24}
        shell={0.42}
        gravity={0.14}
        drag={0.058}
        life={48}
        sway={16}
        seed={34}
      />
      <Burst
        name="萌心小爆破"
        from={LAND_AT + 2}
        durationInFrames={46}
        count={32}
        kind="heart"
        colors={["#ff4da6", "#ff99cc", "#ffe0f0"]}
        size={24}
        speed={20}
        shell={0.48}
        gravity={0.08}
        drag={0.06}
        life={42}
        seed={45}
      />
      <GiftArt
        name="爱心熊猫"
        from={0}
        durationInFrames={TOTAL}
        gift="panda"
        size={SIZE}
        bloom={0.6}
        float={5}
        sway={1.4}
        shineAt={24}
        shineFrames={16}
        style={{
          opacity,
          translate: `0px ${hop.y.toFixed(2)}px`,
          rotate: `${clamp(hop.rot, -15, 15).toFixed(2)}deg`,
          scale,
        }}
      />
      <OrbitRing
        name="竹翠粉心环 · 前"
        from={LAND_AT}
        durationInFrames={68}
        radius={246}
        tilt={0.3}
        roll={-12}
        color="#ff6eb4"
        core="#ffffff"
        arcs={2}
        speed={7}
        side="front"
      />
      <Swirl
        name="竹叶粉心旋风 · 前"
        from={LAND_AT - 2}
        durationInFrames={72}
        radius={205}
        radiusEnd={250}
        tilt={0.34}
        band={165}
        count={30}
        kind="leaf"
        colors={["#00e676", "#69f0ae", "#a7ffcb", "#ff6eb4"]}
        size={26}
        speed={4.6}
        rise={-0.45}
        side="front"
        seed={22}
      />
      <Drift
        name="竹林落叶漫飘"
        from={8}
        durationInFrames={82}
        kind="leaf"
        colors={["#00e676", "#69f0ae", "#b9f6ca"]}
        count={38}
        size={26}
        speed={6.2}
        wind={1.5}
        sway={30}
        fromY={-60}
        toY={1260}
        seed={56}
      />
      <Sparkles
        name="竹林星光"
        from={14}
        durationInFrames={76}
        spreadX={320}
        spreadY={350}
        hollow={0.35}
        count={44}
        colors={["#ffffff", "#80ffbe", "#ffb3d9"]}
        size={21}
        seed={67}
      />
    </Stage>
  );
};
