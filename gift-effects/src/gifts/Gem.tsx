import React from "react";
import { useCurrentFrame } from "remotion";
import {
  Burst,
  Drift,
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
  Swirl,
  Vignette,
  Wash,
} from "../fx";
import { clamp, easeOutExpo, lerp } from "../lib/math";
import { artAlpha, popInScale } from "../lib/pose";
import { CY } from "../stage";

/*
 * 海洋之心（Gem / 深海蓝宝石心）：
 * 深海蓝紫幕启 → 宝石旋转聚焦定格 → 交叉棱镜折射光芒 + 晶莹气泡旋涡自深海升腾。
 */

const TOTAL = 120;
const SIZE = 360;
const ARRIVE = 20;

export const Gem: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 1, 22, 0.28, 0.16);
  const spinIn = lerp(-24, 0, easeOutExpo(clamp(frame / 22)));
  const opacity = artAlpha(frame, TOTAL, 6, 14);

  return (
    <Stage>
      <Wash
        name="深海幻境渐变"
        from={0}
        durationInFrames={TOTAL}
        top="#06457d"
        bottom="#020c1f"
        strength={0.48}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#010918"
        strength={0.56}
      />
      <Glow
        name="深海天蓝辉光"
        from={10}
        durationInFrames={104}
        radius={430}
        color="#00b4ff"
        core="#e3fbff"
        intensity={0.64}
      />
      <LightRays
        name="海底天光束"
        from={12}
        durationInFrames={102}
        radius={700}
        color="#26d7ff"
        accent="#ffffff"
        rays={20}
        speed={5.5}
        intensity={0.58}
        seed={27}
      />
      <Mist
        name="深海薄雾 · 水光"
        from={6}
        durationInFrames={108}
        y={CY + 140}
        spread={280}
        color="#64e8ff"
        count={12}
        size={210}
        intensity={0.22}
        speed={0.9}
        rise={-0.6}
        seed={9}
        blur={24}
      />
      <OrbitRing
        name="深海珍珠环 · 后"
        from={ARRIVE - 2}
        durationInFrames={92}
        radius={270}
        tilt={0.32}
        roll={14}
        color="#00e5ff"
        core="#ffffff"
        arcs={2}
        speed={6.8}
        side="back"
      />
      <Swirl
        name="海底气泡环 · 后"
        from={ARRIVE - 4}
        durationInFrames={94}
        radius={220}
        radiusEnd={260}
        tilt={0.34}
        band={170}
        count={34}
        kind="bubble"
        colors={["#6cf2ff", "#5ca8ff", "#d4fcff"]}
        size={28}
        speed={4.2}
        rise={-0.65}
        side="back"
        seed={16}
      />
      <Flash
        name="棱镜折射闪光"
        from={ARRIVE - 1}
        durationInFrames={15}
        radius={600}
        color="#ccf7ff"
        intensity={0.9}
      />
      <Streak
        name="钻石十字光 · 左斜"
        from={ARRIVE}
        durationInFrames={24}
        length={700}
        thickness={24}
        color="#74ecff"
        intensity={0.9}
        angle={26}
      />
      <Streak
        name="钻石十字光 · 右斜"
        from={ARRIVE}
        durationInFrames={24}
        length={700}
        thickness={24}
        color="#5eb4ff"
        intensity={0.88}
        angle={-26}
      />
      <Shockwave
        name="深海波纹 · 外圈"
        from={ARRIVE}
        durationInFrames={28}
        radius={520}
        color="#00e5ff"
        thickness={54}
        intensity={0.88}
      />
      <Shockwave
        name="深海波纹 · 内圈"
        from={ARRIVE + 5}
        durationInFrames={24}
        radius={400}
        color="#2979ff"
        thickness={36}
        intensity={0.76}
      />
      <Burst
        name="碎钻晶体四溅"
        from={ARRIVE}
        durationInFrames={56}
        count={74}
        kind="shard"
        colors={["#7ef7ff", "#3ea6ff", "#ffffff", "#8affea"]}
        size={22}
        speed={26}
        shell={0.48}
        gravity={0.1}
        drag={0.07}
        life={48}
        seed={51}
      />
      <GiftArt
        name="海洋之心"
        from={0}
        durationInFrames={TOTAL}
        gift="gem"
        size={SIZE}
        bloom={0.56}
        float={7.5}
        sway={1.5}
        shineAt={22}
        shineEvery={36}
        shineFrames={18}
        style={{
          opacity,
          rotate: `${spinIn.toFixed(2)}deg`,
          scale,
        }}
      />
      <OrbitRing
        name="深海珍珠环 · 前"
        from={ARRIVE - 2}
        durationInFrames={92}
        radius={270}
        tilt={0.32}
        roll={14}
        color="#66b3ff"
        core="#ffffff"
        arcs={2}
        speed={6.8}
        side="front"
      />
      <Swirl
        name="海底气泡环 · 前"
        from={ARRIVE - 4}
        durationInFrames={94}
        radius={220}
        radiusEnd={260}
        tilt={0.34}
        band={170}
        count={28}
        kind="bubble"
        colors={["#6cf2ff", "#5ca8ff", "#d4fcff"]}
        size={28}
        speed={4.2}
        rise={-0.65}
        side="front"
        seed={16}
      />
      <Drift
        name="海洋气泡上浮"
        from={10}
        durationInFrames={104}
        kind="bubble"
        colors={["#7cf5ff", "#88c2ff", "#e0fcff"]}
        count={36}
        size={34}
        speed={6.2}
        sway={28}
        fromY={1180}
        toY={120}
        seed={62}
      />
      <Sparkles
        name="晶钻星芒"
        from={16}
        durationInFrames={98}
        spreadX={340}
        spreadY={390}
        hollow={0.35}
        count={62}
        colors={["#ffffff", "#85f4ff", "#6baeff"]}
        size={25}
        seed={39}
      />
    </Stage>
  );
};
