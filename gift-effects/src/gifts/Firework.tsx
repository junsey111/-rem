import React from "react";
import { useCurrentFrame } from "remotion";
import {
  Burst,
  Drift,
  Firework,
  Flash,
  GiftArt,
  Glow,
  LightRays,
  OrbitRing,
  Shockwave,
  Sparkles,
  Stage,
  Streak,
  Vignette,
  Wash,
} from "../fx";
import { clamp, easeOutCubic, lerp } from "../lib/math";
import { artAlpha, popInScale } from "../lib/pose";
import { CX } from "../stage";

/*
 * 星光烟火（FireworkGift）：
 * 双发礼炮曳光冲天引信 → 中心繁花焰火牡丹绽放 → 五发高空错落连环烟花盛典。
 */

const TOTAL = 120;
const SIZE = 350;
const BLOOM_AT = 16;

export const FireworkGift: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 10, 20, 0.14, 0.22);
  const spin = lerp(-36, 12, easeOutCubic(clamp(frame / TOTAL)));
  const opacity = artAlpha(frame, TOTAL, 10, 16);

  return (
    <Stage>
      <Wash
        name="庆典靛紫夜空"
        from={0}
        durationInFrames={TOTAL}
        top="#2b0d59"
        bottom="#060312"
        strength={0.46}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#050212"
        strength={0.56}
      />
      <Glow
        name="牡丹金粉光晕"
        from={10}
        durationInFrames={104}
        radius={430}
        color="#ff4d94"
        core="#fff4c4"
        intensity={0.68}
      />
      <LightRays
        name="庆典烟火光芒"
        from={BLOOM_AT - 2}
        durationInFrames={96}
        radius={690}
        color="#ffd166"
        accent="#ff66b2"
        rays={24}
        speed={8.5}
        intensity={0.6}
        seed={21}
      />
      {/* 5发错落升空连环烟花 */}
      <Firework
        name="高空烟花 · 一号粉金"
        from={4}
        durationInFrames={76}
        x={165}
        y={250}
        radius={205}
        count={92}
        colors={["#ffd166", "#ff5ea8", "#ffffff"]}
        rise={14}
        launchY={1140}
        seed={11}
      />
      <Firework
        name="高空烟花 · 二号冰青"
        from={14}
        durationInFrames={78}
        x={555}
        y={275}
        radius={210}
        count={96}
        colors={["#4eeaff", "#b88cff", "#ffffff"]}
        rise={14}
        launchY={1160}
        seed={22}
      />
      <Firework
        name="高空烟花 · 三号顶空大花"
        from={32}
        durationInFrames={74}
        x={CX}
        y={190}
        radius={245}
        count={115}
        colors={["#ff69b4", "#ffe066", "#ffffff"]}
        rise={12}
        launchY={1060}
        seed={33}
      />
      <Firework
        name="高空烟花 · 四号翠彩"
        from={48}
        durationInFrames={68}
        x={195}
        y={350}
        radius={195}
        count={88}
        colors={["#5ef7b5", "#ffd166", "#ffffff"]}
        rise={10}
        launchY={1050}
        seed={44}
      />
      <Firework
        name="高空烟花 · 五号压轴双彩"
        from={64}
        durationInFrames={56}
        x={520}
        y={340}
        radius={220}
        count={104}
        colors={["#ff5ea8", "#6cf2ff", "#ffffff"]}
        rise={10}
        launchY={1040}
        seed={55}
      />
      <OrbitRing
        name="彩焰环 · 后"
        from={BLOOM_AT + 2}
        durationInFrames={88}
        radius={268}
        tilt={0.3}
        roll={-12}
        color="#ffd166"
        core="#ffffff"
        arcs={3}
        speed={8.5}
        side="back"
      />
      <Flash
        name="中心主爆闪光"
        from={BLOOM_AT - 1}
        durationInFrames={16}
        radius={620}
        color="#ffe89e"
        intensity={0.94}
      />
      <Streak
        name="爆裂横光"
        from={BLOOM_AT}
        durationInFrames={20}
        length={720}
        thickness={28}
        color="#ff77b7"
        intensity={0.9}
      />
      <Shockwave
        name="音爆冲击波 · 粉金"
        from={BLOOM_AT}
        durationInFrames={26}
        radius={530}
        color="#ffd166"
        thickness={58}
        intensity={0.92}
      />
      <Shockwave
        name="音爆冲击波 · 靛蓝"
        from={BLOOM_AT + 5}
        durationInFrames={22}
        radius={420}
        color="#5ce1ff"
        thickness={36}
        intensity={0.76}
      />
      <Burst
        name="中心全向星花"
        from={BLOOM_AT}
        durationInFrames={62}
        count={96}
        kind="spark"
        colors={["#ffffff", "#ffe066", "#ff5ea8", "#4eeaff"]}
        size={9.5}
        speed={34}
        shell={0.56}
        gravity={0.1}
        drag={0.078}
        life={48}
        seed={67}
      />
      <Burst
        name="礼花彩纸爆散"
        from={BLOOM_AT + 2}
        durationInFrames={64}
        count={54}
        kind="confetti"
        colors={["#ff4d94", "#ffd166", "#4eeaff", "#7cffb2"]}
        size={20}
        speed={25}
        shell={0.38}
        gravity={0.18}
        drag={0.055}
        life={56}
        sway={16}
        seed={78}
      />
      <GiftArt
        name="星光烟火"
        from={0}
        durationInFrames={TOTAL}
        gift="firework"
        size={SIZE}
        bloom={0.74}
        float={5}
        sway={1.5}
        shineAt={22}
        shineEvery={34}
        shineFrames={16}
        style={{
          opacity,
          rotate: `${spin.toFixed(2)}deg`,
          scale,
        }}
      />
      <OrbitRing
        name="彩焰环 · 前"
        from={BLOOM_AT + 2}
        durationInFrames={88}
        radius={268}
        tilt={0.3}
        roll={-12}
        color="#ff5ea8"
        core="#ffffff"
        arcs={3}
        speed={8.5}
        side="front"
      />
      <Drift
        name="残晖金星飘落"
        from={22}
        durationInFrames={92}
        kind="star"
        colors={["#ffffff", "#ffe066", "#ff85c0"]}
        count={38}
        size={22}
        speed={5.5}
        sway={24}
        fromY={120}
        toY={1240}
        seed={89}
      />
      <Sparkles
        name="星空余辉"
        from={16}
        durationInFrames={98}
        spreadX={350}
        spreadY={410}
        hollow={0.34}
        count={58}
        colors={["#ffffff", "#ffe066", "#70ebff", "#ff80bf"]}
        size={24}
        seed={91}
      />
    </Stage>
  );
};
