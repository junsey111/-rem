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
  Streak,
  Swirl,
  Vignette,
  Wash,
} from "../fx";
import { clamp, easeOutExpo, lerp } from "../lib/math";
import { artAlpha, popInScale } from "../lib/pose";

/*
 * 浪漫玫瑰（Rose）：
 * 炽热红玫携金辉轻旋盛放 → 深红冲击波 + 花瓣与光泽爱心环绕风暴 → 迎风斜落玫瑰雨。
 */

const TOTAL = 96;
const SIZE = 335;
const BLOOM = 16;

export const Rose: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 0, 20, 0.25, 0.16);
  const rot = lerp(-24, 0, easeOutExpo(clamp(frame / 20)));
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="丝绒深红幕"
        from={0}
        durationInFrames={TOTAL}
        top="#610520"
        bottom="#120208"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#160208"
        strength={0.5}
      />
      <Glow
        name="红玫瑰炽热光晕"
        from={4}
        durationInFrames={86}
        radius={390}
        color="#ff1744"
        core="#ffdbe6"
        intensity={0.64}
      />
      <LightRays
        name="玫瑰柔光束"
        from={BLOOM - 3}
        durationInFrames={76}
        radius={610}
        color="#ff3366"
        accent="#ffe08a"
        rays={16}
        speed={6}
        intensity={0.48}
        seed={9}
      />
      <OrbitRing
        name="绯红金丝环 · 后"
        from={BLOOM}
        durationInFrames={72}
        radius={244}
        tilt={0.32}
        roll={-15}
        color="#ff3366"
        core="#ffffff"
        arcs={2}
        speed={7}
        side="back"
      />
      <Swirl
        name="玫瑰花瓣风暴 · 后"
        from={BLOOM - 3}
        durationInFrames={76}
        radius={205}
        radiusEnd={250}
        tilt={0.35}
        band={160}
        count={42}
        kind="petal"
        colors={["#ff1744", "#ff4d79", "#ff8fab"]}
        size={26}
        speed={5}
        rise={-0.45}
        side="back"
        seed={24}
      />
      <Flash
        name="闪光 · 玫瑰盛放"
        from={BLOOM - 1}
        durationInFrames={14}
        radius={530}
        color="#ffd4df"
        intensity={0.82}
      />
      <Streak
        name="红钻拉丝光斑"
        from={BLOOM}
        durationInFrames={18}
        length={620}
        thickness={20}
        color="#ff4d79"
        intensity={0.82}
      />
      <Shockwave
        name="红玫波纹"
        from={BLOOM}
        durationInFrames={22}
        radius={450}
        color="#ff2e63"
        thickness={46}
        intensity={0.82}
      />
      <Burst
        name="玫瑰花瓣飞散"
        from={BLOOM}
        durationInFrames={54}
        count={68}
        kind="petal"
        colors={["#ff1744", "#ff5280", "#ff9ebb", "#ffe082"]}
        size={26}
        speed={24}
        shell={0.4}
        gravity={0.14}
        drag={0.058}
        life={48}
        sway={18}
        seed={35}
      />
      <GiftArt
        name="浪漫玫瑰"
        from={0}
        durationInFrames={TOTAL}
        gift="rose"
        size={SIZE}
        bloom={0.68}
        float={6.5}
        sway={1.8}
        shineAt={20}
        shineFrames={18}
        style={{
          opacity,
          rotate: `${rot.toFixed(2)}deg`,
          scale,
        }}
      />
      <OrbitRing
        name="绯红金丝环 · 前"
        from={BLOOM}
        durationInFrames={72}
        radius={244}
        tilt={0.32}
        roll={-15}
        color="#ffd166"
        core="#ffffff"
        arcs={2}
        speed={7}
        side="front"
      />
      <Swirl
        name="玫瑰花瓣风暴 · 前"
        from={BLOOM - 3}
        durationInFrames={76}
        radius={205}
        radiusEnd={250}
        tilt={0.35}
        band={160}
        count={34}
        kind="petal"
        colors={["#ff1744", "#ff4d79", "#ff8fab"]}
        size={26}
        speed={5}
        rise={-0.45}
        side="front"
        seed={24}
      />
      <Drift
        name="斜风玫瑰花瓣雨"
        from={8}
        durationInFrames={82}
        kind="petal"
        colors={["#ff1744", "#ff4f7d", "#ff99b8"]}
        count={44}
        size={28}
        speed={7.2}
        wind={2.2}
        sway={32}
        fromY={-60}
        toY={1260}
        seed={46}
      />
      <Sparkles
        name="绯红星芒"
        from={14}
        durationInFrames={74}
        spreadX={310}
        spreadY={350}
        hollow={0.34}
        count={42}
        colors={["#ffffff", "#ffe28a", "#ff85a6"]}
        size={21}
        seed={58}
      />
    </Stage>
  );
};
