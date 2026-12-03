import React from "react";
import { useCurrentFrame } from "remotion";
import {
  Beam,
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
import { artAlpha, popInScale, pulseBeats, slideArriveY } from "../lib/pose";
import { CY } from "../stage";

/*
 * 璀璨皇冠（Crown）：
 * 天顶聚光灯降临 → 皇冠自天而降加冕锁定 → 黄金冲击波 + 皇室蓝宝石碎光与漫天金箔飘落。
 */

const TOTAL = 120;
const SIZE = 365;
const CORONATION = 20;

export const Crown: React.FC = () => {
  const frame = useCurrentFrame();
  const baseScale = popInScale(frame, 2, 22, 0.36, 0.16);
  const pulse = pulseBeats(frame, [CORONATION, 64], 0.08, 4, 16);
  const dy = slideArriveY(frame, TOTAL, -240, CORONATION, -22, 14);
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="皇家丝绒幕"
        from={0}
        durationInFrames={TOTAL}
        top="#3d0e4f"
        bottom="#0d0314"
        strength={0.42}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#120319"
        strength={0.56}
      />
      <Beam
        name="加冕圣光柱"
        from={0}
        durationInFrames={TOTAL}
        topWidth={140}
        bottomWidth={580}
        length={900}
        color="#ffe282"
        intensity={0.62}
        fadeIn={8}
        fadeOut={14}
      />
      <Glow
        name="皇冠金辉"
        from={8}
        durationInFrames={106}
        radius={395}
        color="#ffae00"
        core="#fff8d6"
        intensity={0.68}
      />
      <LightRays
        name="帝国金光束"
        from={CORONATION - 4}
        durationInFrames={96}
        radius={680}
        color="#ffd24d"
        accent="#ffffff"
        rays={20}
        speed={7}
        intensity={0.62}
        seed={15}
      />
      <OrbitRing
        name="黄金星轨环 · 后"
        from={CORONATION}
        durationInFrames={90}
        radius={268}
        tilt={0.28}
        roll={-12}
        color="#ffd447"
        core="#ffffff"
        arcs={3}
        speed={7.5}
        side="back"
      />
      <Swirl
        name="金箔星旋 · 后"
        from={CORONATION - 2}
        durationInFrames={92}
        radius={235}
        radiusEnd={265}
        tilt={0.32}
        band={150}
        count={36}
        kind="flake"
        colors={["#ffe066", "#ffb703", "#fff5b8"]}
        size={20}
        speed={4.8}
        rise={-0.35}
        side="back"
        seed={22}
      />
      <Flash
        name="加冕白金爆闪"
        from={CORONATION - 1}
        durationInFrames={16}
        radius={620}
        color="#fff0a6"
        intensity={0.92}
      />
      <Streak
        name="宝石横斩高光"
        from={CORONATION}
        durationInFrames={22}
        y={CY - 12}
        length={740}
        thickness={30}
        color="#ffd65a"
        intensity={0.95}
      />
      <Shockwave
        name="冲击波 · 帝王金"
        from={CORONATION}
        durationInFrames={26}
        radius={520}
        color="#ffd147"
        thickness={58}
        intensity={0.92}
      />
      <Shockwave
        name="冲击波 · 蓝宝余波"
        from={CORONATION + 4}
        durationInFrames={24}
        radius={430}
        color="#4da6ff"
        thickness={36}
        intensity={0.7}
      />
      <Shockwave
        name="冲击波 · 二次辉震"
        from={64}
        durationInFrames={24}
        radius={460}
        color="#ffd45e"
        thickness={40}
        intensity={0.72}
      />
      <Burst
        name="皇冠金箔礼炮"
        from={CORONATION}
        durationInFrames={62}
        count={86}
        kind="flake"
        colors={["#ffe066", "#ffbe0b", "#fff3b0", "#ff5978"]}
        size={17}
        speed={26}
        shell={0.4}
        gravity={0.18}
        drag={0.055}
        life={54}
        sway={16}
        seed={31}
      />
      <Burst
        name="蓝宝石碎钻飞溅"
        from={CORONATION}
        durationInFrames={48}
        count={44}
        kind="shard"
        colors={["#4ea8ff", "#99d1ff", "#ffffff"]}
        size={20}
        speed={29}
        shell={0.62}
        gravity={0.12}
        drag={0.07}
        life={40}
        seed={43}
      />
      <GiftArt
        name="璀璨皇冠"
        from={0}
        durationInFrames={TOTAL}
        gift="crown"
        size={SIZE}
        bloom={0.74}
        float={6}
        sway={1.4}
        shineAt={24}
        shineEvery={38}
        shineFrames={18}
        style={{
          opacity,
          translate: `0px ${dy.toFixed(2)}px`,
          scale: baseScale + pulse,
        }}
      />
      <OrbitRing
        name="黄金星轨环 · 前"
        from={CORONATION}
        durationInFrames={90}
        radius={268}
        tilt={0.28}
        roll={-12}
        color="#4ea8ff"
        core="#ffffff"
        arcs={3}
        speed={7.5}
        side="front"
      />
      <Swirl
        name="金箔星旋 · 前"
        from={CORONATION - 2}
        durationInFrames={92}
        radius={235}
        radiusEnd={265}
        tilt={0.32}
        band={150}
        count={30}
        kind="flake"
        colors={["#ffe066", "#ffb703", "#fff5b8"]}
        size={20}
        speed={4.8}
        rise={-0.35}
        side="front"
        seed={22}
      />
      <Drift
        name="漫天黄金箔雨"
        from={16}
        durationInFrames={98}
        kind="flake"
        colors={["#ffe066", "#ffc300", "#fff4c2"]}
        count={40}
        size={20}
        speed={6.6}
        sway={30}
        fromY={-60}
        toY={1260}
        seed={66}
      />
      <Sparkles
        name="皇冠星闪"
        from={16}
        durationInFrames={98}
        spreadX={320}
        spreadY={360}
        hollow={0.32}
        count={60}
        colors={["#ffffff", "#ffe26a", "#7ec4ff"]}
        size={24}
        seed={88}
      />
    </Stage>
  );
};
