import React from "react";
import { useCurrentFrame } from "remotion";
import {
  Beam,
  Burst,
  Drift,
  Firework,
  Flash,
  GiftArt,
  Glow,
  LightRays,
  Mist,
  OrbitRing,
  Shockwave,
  Sparkles,
  Stage,
  Streak,
  Vignette,
  Wash,
} from "../fx";
import { artAlpha, popInScale, slideArriveY } from "../lib/pose";
import { CX, CY } from "../stage";

/*
 * 梦幻城堡（Castle）：
 * 极光降临圣光柱 → 云雾缭绕中城堡巍然升起 → 黄金冲击波锁定 → 四发盛世礼花在城堡尖塔上空轮番绽放。
 */

const TOTAL = 120;
const SIZE = 385;
const ARRIVE = 20;

export const Castle: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 2, 24, 0.34, 0.14);
  const dy = slideArriveY(frame, TOTAL, 140, 24, -18, 14);
  const opacity = artAlpha(frame, TOTAL, 6, 14);

  return (
    <Stage>
      <Wash
        name="极光夜幕"
        from={0}
        durationInFrames={TOTAL}
        top="#311773"
        bottom="#08041a"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#070316"
        strength={0.58}
      />
      <Beam
        name="圣光降临光柱"
        from={0}
        durationInFrames={TOTAL}
        topWidth={160}
        bottomWidth={640}
        length={920}
        color="#ffd98a"
        intensity={0.56}
        fadeIn={12}
        fadeOut={16}
      />
      <Glow
        name="城堡极光辉晕"
        from={6}
        durationInFrames={108}
        radius={430}
        color="#9d6bff"
        core="#fff4c4"
        intensity={0.62}
      />
      <LightRays
        name="皇家放射光"
        from={14}
        durationInFrames={100}
        radius={690}
        color="#ffd269"
        accent="#b894ff"
        rays={22}
        speed={5.5}
        intensity={0.58}
        seed={12}
      />
      <Mist
        name="云海仙雾 · 后"
        from={4}
        durationInFrames={112}
        y={CY + 170}
        spread={170}
        color="#e8dcff"
        count={16}
        size={220}
        intensity={0.34}
        speed={1.2}
        seed={8}
        blur={22}
      />
      <Firework
        name="城堡烟花 · 左峰"
        from={18}
        durationInFrames={78}
        x={150}
        y={270}
        radius={195}
        count={88}
        colors={["#ffd45e", "#ff66b2", "#ffffff"]}
        rise={12}
        launchY={1020}
        seed={101}
      />
      <Firework
        name="城堡烟花 · 右峰"
        from={34}
        durationInFrames={76}
        x={575}
        y={250}
        radius={205}
        count={92}
        colors={["#66f0ff", "#b388ff", "#ffffff"]}
        rise={12}
        launchY={1040}
        seed={202}
      />
      <Firework
        name="城堡烟花 · 皇冠顶空"
        from={52}
        durationInFrames={64}
        x={CX}
        y={195}
        radius={240}
        count={110}
        colors={["#ffe066", "#ff4da6", "#7df9ff"]}
        rise={10}
        launchY={980}
        seed={303}
      />
      <Firework
        name="城堡烟花 · 收官齐鸣"
        from={68}
        durationInFrames={52}
        x={510}
        y={315}
        radius={185}
        count={80}
        colors={["#ff70a6", "#ffd166", "#ffffff"]}
        rise={9}
        launchY={1020}
        seed={404}
      />
      <OrbitRing
        name="极光金环 · 后"
        from={ARRIVE - 2}
        durationInFrames={92}
        y={CY + 40}
        radius={282}
        tilt={0.27}
        roll={-10}
        color="#ffd166"
        core="#ffffff"
        arcs={3}
        speed={5.5}
        side="back"
      />
      <Flash
        name="闪光 · 城堡落成"
        from={ARRIVE - 1}
        durationInFrames={16}
        radius={620}
        color="#ffebb3"
        intensity={0.86}
      />
      <Streak
        name="黄金地平线光斑"
        from={ARRIVE}
        durationInFrames={22}
        y={CY + 70}
        length={740}
        thickness={28}
        color="#ffd46b"
        intensity={0.9}
      />
      <Shockwave
        name="冲击波 · 金环"
        from={ARRIVE}
        durationInFrames={28}
        radius={540}
        color="#ffd166"
        thickness={58}
        intensity={0.9}
      />
      <Shockwave
        name="冲击波 · 紫晶余波"
        from={ARRIVE + 4}
        durationInFrames={26}
        radius={460}
        color="#b388ff"
        thickness={40}
        intensity={0.72}
      />
      <Burst
        name="金箔星屑迸发"
        from={ARRIVE}
        durationInFrames={60}
        count={84}
        kind="flake"
        colors={["#ffe066", "#ff9ecd", "#8cecff"]}
        size={16}
        speed={24}
        shell={0.45}
        gravity={0.14}
        drag={0.06}
        life={52}
        sway={14}
        seed={55}
      />
      <GiftArt
        name="梦幻城堡"
        from={0}
        durationInFrames={TOTAL}
        gift="castle"
        size={SIZE}
        bloom={0.68}
        float={5.5}
        sway={0.9}
        shineAt={28}
        shineEvery={46}
        shineFrames={20}
        style={{
          opacity,
          translate: `0px ${dy.toFixed(2)}px`,
          scale,
        }}
      />
      <OrbitRing
        name="极光金环 · 前"
        from={ARRIVE - 2}
        durationInFrames={92}
        y={CY + 40}
        radius={282}
        tilt={0.27}
        roll={-10}
        color="#64ffda"
        core="#ffffff"
        arcs={3}
        speed={5.5}
        side="front"
      />
      <Mist
        name="浮云仙雾 · 前"
        from={10}
        durationInFrames={104}
        y={CY + 205}
        spread={95}
        color="#ffffff"
        count={10}
        size={170}
        intensity={0.26}
        speed={1.3}
        seed={24}
        blur={18}
      />
      <Drift
        name="漫天星钻飘升"
        from={16}
        durationInFrames={98}
        kind="shard"
        colors={["#ffe58f", "#d5b8ff", "#88f7e2"]}
        count={34}
        size={22}
        speed={5.2}
        sway={24}
        fromY={1080}
        toY={130}
        seed={71}
      />
      <Sparkles
        name="塔尖星光"
        from={16}
        durationInFrames={98}
        spreadX={340}
        spreadY={420}
        hollow={0.34}
        count={64}
        colors={["#ffffff", "#ffe27a", "#b89aff"]}
        size={24}
        seed={18}
      />
    </Stage>
  );
};
