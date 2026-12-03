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
  Mist,
  OrbitRing,
  Shockwave,
  Sparkles,
  Stage,
  Swirl,
  Vignette,
  Wash,
} from "../fx";
import { artAlpha, popInScale, pulseBeats } from "../lib/pose";
import { CY } from "../stage";

/*
 * 梦幻香水（Perfume）：
 * 柔和聚光灯亮相 → 香水瓶两度轻按喷出（第20帧 & 第52帧）梦幻紫蜜桃色香雾与晶莹香露水滴 + 梦幻泡泡萦绕。
 */

const TOTAL = 100;
const SIZE = 345;
const SPRAY_1 = 20;
const SPRAY_2 = 52;
const NOZZLE_Y = CY - SIZE * 0.34;

export const Perfume: React.FC = () => {
  const frame = useCurrentFrame();
  const baseScale = popInScale(frame, 0, 18, 0.28, 0.16);
  const press = pulseBeats(frame, [SPRAY_1 - 2, SPRAY_2 - 2], 0.07, 2, 10);
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="薰衣草蜜桃香氛幕"
        from={0}
        durationInFrames={TOTAL}
        top="#4d1c63"
        bottom="#12061c"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#12051c"
        strength={0.5}
      />
      <Beam
        name="香氛聚光灯"
        from={0}
        durationInFrames={TOTAL}
        topWidth={130}
        bottomWidth={520}
        length={860}
        color="#f3c6ff"
        intensity={0.48}
        fadeIn={8}
        fadeOut={14}
      />
      <Glow
        name="香氛琥珀紫晕"
        from={4}
        durationInFrames={90}
        radius={400}
        color="#ce93d8"
        core="#ffe4cc"
        intensity={0.62}
      />
      <LightRays
        name="星雾折射光"
        from={SPRAY_1 - 4}
        durationInFrames={80}
        radius={620}
        color="#ea80fc"
        accent="#ffbe99"
        rays={16}
        speed={5.5}
        intensity={0.46}
        seed={17}
      />
      <OrbitRing
        name="香氛星轨 · 后"
        from={SPRAY_1}
        durationInFrames={72}
        radius={248}
        tilt={0.32}
        roll={-14}
        color="#ea80fc"
        core="#ffffff"
        arcs={2}
        speed={6.5}
        side="back"
      />
      <Swirl
        name="微光星雾圈 · 后"
        from={14}
        durationInFrames={80}
        radius={205}
        radiusEnd={255}
        tilt={0.34}
        band={165}
        count={32}
        kind="bubble"
        colors={["#ea80fc", "#ffab91", "#fff59d"]}
        size={26}
        speed={4}
        rise={-0.55}
        side="back"
        seed={24}
      />
      {/* 第一轮按压喷雾 */}
      <Mist
        name="香氛雾团 · 第一喷"
        from={SPRAY_1}
        durationInFrames={46}
        y={NOZZLE_Y - 70}
        spread={150}
        color="#f5c6ff"
        count={14}
        size={150}
        intensity={0.42}
        speed={1.4}
        rise={-1.8}
        seed={31}
        fadeIn={4}
        fadeOut={18}
        blur={20}
      />
      <Flash
        name="喷口闪光 · 第一喷"
        from={SPRAY_1}
        durationInFrames={14}
        y={NOZZLE_Y}
        radius={460}
        color="#ffddf8"
        intensity={0.85}
      />
      <Shockwave
        name="香雾扩散环 · 第一喷"
        from={SPRAY_1}
        durationInFrames={24}
        y={NOZZLE_Y}
        radius={460}
        color="#e070ff"
        thickness={44}
        intensity={0.78}
      />
      <Burst
        name="香露水滴 · 第一喷"
        from={SPRAY_1}
        durationInFrames={54}
        y={NOZZLE_Y}
        count={58}
        kind="drop"
        colors={["#f4b8ff", "#ffbfa8", "#fff5b8"]}
        size={20}
        direction={-90}
        spread={140}
        speed={24}
        shell={0.36}
        gravity={0.14}
        drag={0.055}
        life={48}
        sway={12}
        seed={38}
      />
      {/* 第二轮按压喷雾 */}
      <Mist
        name="香氛雾团 · 第二喷"
        from={SPRAY_2}
        durationInFrames={44}
        y={NOZZLE_Y - 75}
        spread={160}
        color="#ffd0b8"
        count={14}
        size={160}
        intensity={0.38}
        speed={1.6}
        rise={-2.0}
        seed={49}
        fadeIn={4}
        fadeOut={18}
        blur={20}
      />
      <Flash
        name="喷口闪光 · 第二喷"
        from={SPRAY_2}
        durationInFrames={14}
        y={NOZZLE_Y}
        radius={460}
        color="#ffe5d9"
        intensity={0.8}
      />
      <Shockwave
        name="香雾扩散环 · 第二喷"
        from={SPRAY_2}
        durationInFrames={22}
        y={NOZZLE_Y}
        radius={480}
        color="#ffab91"
        thickness={42}
        intensity={0.76}
      />
      <Burst
        name="碎晶香尘 · 第二喷"
        from={SPRAY_2}
        durationInFrames={46}
        y={NOZZLE_Y}
        count={54}
        kind="shard"
        colors={["#f2b5ff", "#ffffff", "#ffbe9e"]}
        size={18}
        direction={-90}
        spread={160}
        speed={22}
        shell={0.44}
        gravity={0.08}
        drag={0.065}
        life={42}
        seed={59}
      />
      <GiftArt
        name="梦幻香水"
        from={0}
        durationInFrames={TOTAL}
        gift="perfume"
        size={SIZE}
        bloom={0.66}
        float={6}
        sway={1.4}
        shineAt={22}
        shineEvery={32}
        shineFrames={16}
        style={{
          opacity,
          scale: baseScale + press,
        }}
      />
      <OrbitRing
        name="香氛星轨 · 前"
        from={SPRAY_1}
        durationInFrames={72}
        radius={248}
        tilt={0.32}
        roll={-14}
        color="#ffab91"
        core="#ffffff"
        arcs={2}
        speed={6.5}
        side="front"
      />
      <Swirl
        name="微光星雾圈 · 前"
        from={14}
        durationInFrames={80}
        radius={205}
        radiusEnd={255}
        tilt={0.34}
        band={165}
        count={26}
        kind="bubble"
        colors={["#ea80fc", "#ffab91", "#fff59d"]}
        size={26}
        speed={4}
        rise={-0.55}
        side="front"
        seed={24}
      />
      <Drift
        name="香雾粉尘上浮"
        from={12}
        durationInFrames={84}
        kind="glow"
        colors={["#f0b3ff", "#ffc2ab", "#fff8c4"]}
        count={36}
        size={34}
        speed={5}
        sway={26}
        fromY={1040}
        toY={130}
        seed={72}
      />
      <Sparkles
        name="钻石瓶身闪光"
        from={14}
        durationInFrames={78}
        spreadX={320}
        spreadY={360}
        hollow={0.32}
        count={48}
        colors={["#ffffff", "#f5bfff", "#ffd0b8"]}
        size={22}
        seed={84}
      />
    </Stage>
  );
};
