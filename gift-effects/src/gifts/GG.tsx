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
  SpeedLines,
  Stage,
  Streak,
  Vignette,
  Wash,
} from "../fx";
import { artAlpha, impactShake, popInScale, pulseBeats } from "../lib/pose";

/*
 * 高能霓虹 GG（GG）：
 * 赛博朋克疾驰速度线切入 → 双重闪电爆闪锁定 + 第46帧二次超频冲能 → 青粉对转轨道环 + 高能碎晶迸发。
 */

const TOTAL = 96;
const SIZE = 340;
const SNAP = 13;
const OVERCLOCK = 48;

export const GG: React.FC = () => {
  const frame = useCurrentFrame();
  const baseScale = popInScale(frame, 0, SNAP, 0.2, 0.22);
  const pulse = pulseBeats(frame, [SNAP, OVERCLOCK], 0.13, 2, 11);
  const shake = impactShake(frame, [SNAP, OVERCLOCK], 9, 10);
  const opacity = artAlpha(frame, TOTAL, 4, 14);

  return (
    <Stage>
      <Wash
        name="赛博电紫背景幕"
        from={0}
        durationInFrames={TOTAL}
        top="#2b0b5e"
        bottom="#050214"
        strength={0.48}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#050214"
        strength={0.55}
      />
      <SpeedLines
        name="超频速度线 · 入场"
        from={0}
        durationInFrames={22}
        angle={0}
        count={36}
        color="#00f5d4"
        length={400}
        thickness={3.2}
        speed={90}
        intensity={0.62}
        seed={7}
      />
      <Glow
        name="高能青紫核心光"
        from={4}
        durationInFrames={86}
        radius={400}
        color="#00f5d4"
        core="#ffffff"
        intensity={0.66}
        pulse={0.1}
        pulseSpeed={0.34}
      />
      <LightRays
        name="电光放射矩阵"
        from={SNAP - 2}
        durationInFrames={78}
        radius={650}
        color="#00f5d4"
        accent="#ff007f"
        rays={20}
        speed={11}
        intensity={0.56}
        seed={19}
      />
      {/* 两条高转速反向霓虹能量环 */}
      <OrbitRing
        name="极青能量环 · 后"
        from={SNAP}
        durationInFrames={76}
        radius={250}
        tilt={0.28}
        roll={-22}
        color="#00f5d4"
        core="#ffffff"
        arcs={3}
        speed={13}
        side="back"
      />
      <OrbitRing
        name="电粉副环 · 后"
        from={SNAP + 3}
        durationInFrames={72}
        radius={218}
        tilt={0.32}
        roll={22}
        color="#ff007f"
        core="#ffffff"
        arcs={2}
        speed={-11}
        side="back"
      />
      <Flash
        name="赛博电光 · 锁定"
        from={SNAP - 1}
        durationInFrames={14}
        radius={600}
        color="#a6fff2"
        intensity={0.94}
      />
      <Streak
        name="水平电光横斩"
        from={SNAP}
        durationInFrames={18}
        length={760}
        thickness={30}
        color="#00f5d4"
        intensity={0.95}
      />
      <Shockwave
        name="高能冲击波 · 极青"
        from={SNAP}
        durationInFrames={22}
        radius={510}
        color="#00f5d4"
        thickness={54}
        intensity={0.92}
      />
      <Shockwave
        name="高能冲击波 · 电粉"
        from={SNAP + 4}
        durationInFrames={20}
        radius={430}
        color="#ff007f"
        thickness={36}
        intensity={0.8}
      />
      <Burst
        name="电光火花 · 锁定"
        from={SNAP}
        durationInFrames={48}
        count={74}
        kind="spark"
        colors={["#ffffff", "#00f5d4", "#ff007f", "#ffee32"]}
        size={8.5}
        speed={34}
        shell={0.58}
        gravity={0.08}
        drag={0.08}
        life={38}
        seed={21}
      />
      <Burst
        name="霓虹碎晶迸发"
        from={SNAP + 2}
        durationInFrames={48}
        count={42}
        kind="shard"
        colors={["#00f5d4", "#ff4da6", "#ffee32", "#ffffff"]}
        size={20}
        speed={26}
        shell={0.48}
        gravity={0.1}
        drag={0.07}
        life={42}
        seed={33}
      />
      {/* 第48帧二次超频爆击 */}
      <Flash
        name="超频爆击闪光"
        from={OVERCLOCK - 1}
        durationInFrames={12}
        radius={560}
        color="#ffc4e8"
        intensity={0.85}
      />
      <Shockwave
        name="超频音爆"
        from={OVERCLOCK}
        durationInFrames={22}
        radius={530}
        color="#ffee32"
        thickness={50}
        intensity={0.88}
      />
      <SpeedLines
        name="超频速度线 · 二段"
        from={OVERCLOCK - 2}
        durationInFrames={18}
        angle={180}
        count={32}
        color="#ff3399"
        length={380}
        thickness={3}
        speed={96}
        intensity={0.6}
        seed={44}
      />
      <GiftArt
        name="高能 GG 徽章"
        from={0}
        durationInFrames={TOTAL}
        gift="gg"
        size={SIZE}
        bloom={0.7}
        float={5}
        sway={1.5}
        shineAt={16}
        shineEvery={32}
        shineFrames={14}
        style={{
          opacity,
          translate: `${shake.x.toFixed(2)}px ${shake.y.toFixed(2)}px`,
          scale: baseScale + pulse,
        }}
      />
      <OrbitRing
        name="极青能量环 · 前"
        from={SNAP}
        durationInFrames={76}
        radius={250}
        tilt={0.28}
        roll={-22}
        color="#00f5d4"
        core="#ffffff"
        arcs={3}
        speed={13}
        side="front"
      />
      <OrbitRing
        name="电粉副环 · 前"
        from={SNAP + 3}
        durationInFrames={72}
        radius={218}
        tilt={0.32}
        roll={22}
        color="#ff007f"
        core="#ffffff"
        arcs={2}
        speed={-11}
        side="front"
      />
      <Drift
        name="霓虹像素彩纸"
        from={12}
        durationInFrames={78}
        kind="confetti"
        colors={["#00f5d4", "#ff007f", "#ffee32", "#b388ff"]}
        count={36}
        size={19}
        speed={7.2}
        sway={24}
        fromY={-50}
        toY={1250}
        seed={55}
      />
      <Sparkles
        name="赛博电光星点"
        from={12}
        durationInFrames={76}
        spreadX={320}
        spreadY={350}
        hollow={0.34}
        count={48}
        colors={["#ffffff", "#00f5d4", "#ff4da6", "#ffee32"]}
        size={22}
        seed={66}
      />
    </Stage>
  );
};
