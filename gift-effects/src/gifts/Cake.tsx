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
import { CX, CY } from "../stage";

/*
 * 生日派对（Cake）：
 * Q弹落台（带落地压缩回弹）→ 左右双路礼炮斜向齐射彩纸糖针 → 蛋糕烛光温暖摇曳 + 欢庆彩花雨。
 */

const TOTAL = 110;
const SIZE = 365;
const LAND_AT = 16;
/** 蛋糕顶部蜡烛火焰定位 */
const CANDLE_X = CX + SIZE * 0.05;
const CANDLE_Y = CY - SIZE * 0.37;

const cakeScale = (frame: number) => {
  const pop = popInScale(frame, 1, LAND_AT, 0.25, 0.2);
  // 第15-21帧落地瞬间短暂 Q 弹压扁，增加甜点软萌弹性
  if (frame >= 14 && frame <= 23) {
    const k = Math.sin(((frame - 14) / 9) * Math.PI);
    return `${(pop * (1 + k * 0.14)).toFixed(3)} ${(pop * (1 - k * 0.1)).toFixed(3)}`;
  }
  return pop;
};

export const Cake: React.FC = () => {
  const frame = useCurrentFrame();
  const dropY = lerp(-240, 0, easeOutCubic(clamp(frame / LAND_AT)));
  const opacity = artAlpha(frame, TOTAL, 5, 14);
  const scale = cakeScale(frame);

  return (
    <Stage>
      <Wash
        name="甜粉派对氛围罩"
        from={0}
        durationInFrames={TOTAL}
        top="#59124d"
        bottom="#140518"
        strength={0.42}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#140417"
        strength={0.5}
      />
      <Glow
        name="派对暖粉背光"
        from={6}
        durationInFrames={98}
        radius={410}
        color="#ff52a8"
        core="#fff3cf"
        intensity={0.62}
      />
      <LightRays
        name="生日狂欢放射光"
        from={LAND_AT - 2}
        durationInFrames={88}
        radius={660}
        color="#ffd25e"
        accent="#ff70b8"
        rays={18}
        speed={7.5}
        intensity={0.54}
        seed={16}
      />
      {/* 顶部双发庆祝小烟花 */}
      <Firework
        name="派对烟花 · 左"
        from={14}
        durationInFrames={72}
        x={160}
        y={255}
        radius={175}
        count={76}
        colors={["#ff66b2", "#ffd166", "#ffffff"]}
        rise={10}
        launchY={960}
        seed={109}
      />
      <Firework
        name="派对烟花 · 右"
        from={36}
        durationInFrames={68}
        x={560}
        y={260}
        radius={175}
        count={76}
        colors={["#4eeaff", "#ffea61", "#ffffff"]}
        rise={10}
        launchY={960}
        seed={219}
      />
      <OrbitRing
        name="糖霜彩环 · 后"
        from={LAND_AT}
        durationInFrames={82}
        y={CY + 30}
        radius={268}
        tilt={0.28}
        roll={-10}
        color="#ff69b4"
        core="#ffffff"
        arcs={3}
        speed={7}
        side="back"
      />
      <Flash
        name="闪光 · 派对开场"
        from={LAND_AT - 1}
        durationInFrames={14}
        radius={580}
        color="#ffdfeb"
        intensity={0.86}
      />
      <Streak
        name="派对高光拉丝"
        from={LAND_AT}
        durationInFrames={20}
        length={700}
        thickness={24}
        color="#ffd166"
        intensity={0.84}
      />
      <Shockwave
        name="冲击波 · 欢呼"
        from={LAND_AT}
        durationInFrames={24}
        radius={490}
        color="#ff66b2"
        thickness={52}
        intensity={0.85}
      />
      {/* 左右两支礼炮向舞台中央交叉喷发彩带 */}
      <Burst
        name="左礼炮 · 彩带糖针"
        from={LAND_AT + 1}
        durationInFrames={68}
        x={70}
        y={1040}
        count={72}
        kind="confetti"
        colors={["#ff4081", "#ffd740", "#40e0ff", "#69f0ae"]}
        size={21}
        direction={-58}
        spread={38}
        speed={34}
        shell={0.25}
        gravity={0.26}
        drag={0.032}
        life={64}
        stagger={6}
        sway={14}
        seed={31}
      />
      <Burst
        name="右礼炮 · 彩带糖针"
        from={LAND_AT + 4}
        durationInFrames={68}
        x={650}
        y={1040}
        count={72}
        kind="confetti"
        colors={["#ff4081", "#ffd740", "#40e0ff", "#69f0ae"]}
        size={21}
        direction={-122}
        spread={38}
        speed={34}
        shell={0.25}
        gravity={0.26}
        drag={0.032}
        life={64}
        stagger={6}
        sway={14}
        seed={42}
      />
      <Burst
        name="中心糖针迸发"
        from={LAND_AT}
        durationInFrames={54}
        count={68}
        kind="sprinkle"
        colors={["#ff5ea8", "#ffd740", "#38e8ff", "#69f0ae", "#ffffff"]}
        size={18}
        speed={24}
        shell={0.44}
        gravity={0.22}
        drag={0.06}
        life={48}
        seed={53}
      />
      <GiftArt
        name="生日派对"
        from={0}
        durationInFrames={TOTAL}
        gift="cake"
        size={SIZE}
        bloom={0.62}
        float={5}
        sway={1.1}
        shineAt={24}
        shineEvery={40}
        shineFrames={16}
        style={{
          opacity,
          translate: `0px ${dropY.toFixed(2)}px`,
          scale,
        }}
      />
      {/* 精准叠加在蛋糕顶蜡烛芯上的摇曳火光 */}
      <Glow
        name="顶部蜡烛烛光"
        from={LAND_AT}
        durationInFrames={82}
        x={CANDLE_X}
        y={CANDLE_Y}
        radius={88}
        color="#ffaa2b"
        core="#ffffff"
        intensity={0.9}
        pulse={0.18}
        pulseSpeed={0.55}
        fadeIn={4}
        fadeOut={12}
      />
      <OrbitRing
        name="糖霜彩环 · 前"
        from={LAND_AT}
        durationInFrames={82}
        y={CY + 30}
        radius={268}
        tilt={0.28}
        roll={-10}
        color="#40e0ff"
        core="#ffffff"
        arcs={3}
        speed={7}
        side="front"
      />
      <Drift
        name="彩色糖果纸雨"
        from={18}
        durationInFrames={86}
        kind="confetti"
        colors={["#ff4d94", "#ffd740", "#40e0ff", "#69f0ae"]}
        count={42}
        size={22}
        speed={6.8}
        sway={30}
        fromY={-60}
        toY={1260}
        seed={64}
      />
      <Sparkles
        name="派对星光"
        from={16}
        durationInFrames={86}
        spreadX={330}
        spreadY={370}
        hollow={0.34}
        count={50}
        colors={["#ffffff", "#ffe066", "#ff85c0", "#70eaff"]}
        size={22}
        seed={75}
      />
    </Stage>
  );
};
