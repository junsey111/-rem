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
  Vignette,
  Wash,
} from "../fx";
import { clamp, easeOutCubic, lerp } from "../lib/math";
import { artAlpha, popInScale } from "../lib/pose";
import { CX, CY } from "../stage";

/*
 * 醇香咖啡（Coffee）：
 * 暖金琥珀幕布开启 → 翡翠金纹咖啡杯温润滑入 → 袅袅热气蒸汽团与拿铁奶香爱心自杯口缓缓升腾。
 */

const TOTAL = 96;
const SIZE = 335;
const SETTLE = 16;

export const Coffee: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 0, SETTLE, 0.35, 0.12);
  const dx = lerp(-140, 0, easeOutCubic(clamp(frame / SETTLE)));
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="暖咖琥珀氛围幕"
        from={0}
        durationInFrames={TOTAL}
        top="#542c0d"
        bottom="#140804"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#140803"
        strength={0.5}
      />
      <Glow
        name="暖心金棕背光"
        from={4}
        durationInFrames={86}
        radius={390}
        color="#ff9e2c"
        core="#fff4dc"
        intensity={0.6}
      />
      <LightRays
        name="咖啡晨光微束"
        from={SETTLE - 3}
        durationInFrames={76}
        radius={590}
        color="#ffbe55"
        accent="#fff2d6"
        rays={14}
        speed={4.5}
        intensity={0.42}
        seed={14}
      />
      {/* 自杯口向上袅袅飘散的咖啡热气蒸汽 */}
      <Mist
        name="杯口热气 · 后层蒸汽"
        from={10}
        durationInFrames={82}
        y={CY - 125}
        spread={170}
        color="#fff1de"
        count={16}
        size={130}
        intensity={0.38}
        speed={0.6}
        rise={-2.8}
        xMin={CX - 140}
        xMax={CX + 140}
        seed={18}
        blur={18}
      />
      <OrbitRing
        name="金杯暖光环 · 后"
        from={SETTLE}
        durationInFrames={72}
        y={CY + 30}
        radius={244}
        tilt={0.28}
        roll={-8}
        color="#ffb74d"
        core="#ffffff"
        arcs={2}
        speed={5.5}
        side="back"
      />
      <Flash
        name="落杯微闪"
        from={SETTLE - 1}
        durationInFrames={14}
        radius={500}
        color="#ffebd2"
        intensity={0.75}
      />
      <Shockwave
        name="醇香波纹"
        from={SETTLE}
        durationInFrames={22}
        y={CY + 24}
        radius={430}
        color="#ffb300"
        thickness={40}
        intensity={0.74}
      />
      <Burst
        name="拉花暖心浮沫"
        from={SETTLE}
        durationInFrames={54}
        y={CY - 55}
        count={42}
        kind="heart"
        colors={["#ffe0b2", "#ffb74d", "#ff8a65", "#ffffff"]}
        size={22}
        direction={-90}
        spread={120}
        speed={17}
        shell={0.35}
        gravity={-0.06}
        drag={0.055}
        life={50}
        sway={16}
        seed={29}
      />
      <GiftArt
        name="醇香咖啡"
        from={0}
        durationInFrames={TOTAL}
        gift="coffee"
        size={SIZE}
        bloom={0.58}
        float={5}
        sway={1.0}
        shineAt={22}
        shineFrames={18}
        style={{
          opacity,
          translate: `${dx.toFixed(2)}px 0px`,
          scale,
        }}
      />
      <OrbitRing
        name="金杯暖光环 · 前"
        from={SETTLE}
        durationInFrames={72}
        y={CY + 30}
        radius={244}
        tilt={0.28}
        roll={-8}
        color="#ff8a65"
        core="#ffffff"
        arcs={2}
        speed={5.5}
        side="front"
      />
      <Drift
        name="香醇拉花爱心升腾"
        from={10}
        durationInFrames={80}
        kind="heart"
        colors={["#ffe0b2", "#ffb300", "#ff8a80"]}
        count={24}
        size={26}
        speed={4.8}
        sway={26}
        xMin={CX - 150}
        xMax={CX + 150}
        fromY={CY - 40}
        toY={90}
        seed={42}
      />
      <Drift
        name="暖金微尘上浮"
        from={12}
        durationInFrames={78}
        kind="glow"
        colors={["#fff3e0", "#ffd180", "#ffab40"]}
        count={28}
        size={28}
        speed={4.4}
        sway={24}
        fromY={960}
        toY={130}
        seed={57}
      />
      <Sparkles
        name="金瓷星光"
        from={14}
        durationInFrames={74}
        spreadX={300}
        spreadY={330}
        hollow={0.34}
        count={38}
        colors={["#ffffff", "#ffe082", "#ffcc80"]}
        size={20}
        seed={63}
      />
    </Stage>
  );
};
