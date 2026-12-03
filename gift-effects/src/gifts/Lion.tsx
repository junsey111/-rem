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
import { clamp, easeInCubic, lerp } from "../lib/math";
import { artAlpha, impactShake, pulseBeats } from "../lib/pose";
import { CY } from "../stage";

/*
 * 黄金雄狮（Lion）：
 * 黄金怒狮从天雷猛砸落台（伴随镜头微震）→ 两次怒吼脉冲波横扫全屏 → 熔金火星翻涌升空。
 */

const TOTAL = 120;
const SIZE = 390;
const SLAM_AT = 13;
const ROAR_1 = 46;
const ROAR_2 = 76;

const lionScale = (frame: number) => {
  if (frame < SLAM_AT) {
    // 自上空极速扑下压迫感
    const t = easeInCubic(clamp(frame / SLAM_AT));
    return lerp(2.05, 1.0, t);
  }
  const settle =
    frame < SLAM_AT + 8
      ? 1 + Math.sin(((frame - SLAM_AT) / 8) * Math.PI) * 0.08
      : 1;
  return settle + pulseBeats(frame, [ROAR_1, ROAR_2], 0.14, 4, 15);
};

export const Lion: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = lionScale(frame);
  const shake = impactShake(frame, [SLAM_AT, ROAR_1, ROAR_2], 14, 14);
  const opacity = artAlpha(frame, TOTAL, 3, 14);

  return (
    <Stage>
      <Wash
        name="黄金烈焰背景幕"
        from={0}
        durationInFrames={TOTAL}
        top="#5e2100"
        bottom="#120403"
        strength={0.48}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#140400"
        strength={0.6}
      />
      <SpeedLines
        name="霸气急降速度线"
        from={0}
        durationInFrames={18}
        angle={90}
        count={34}
        color="#ffc84d"
        length={380}
        thickness={3.2}
        speed={85}
        intensity={0.62}
        seed={7}
      />
      <Glow
        name="狮王熔金神光"
        from={8}
        durationInFrames={106}
        radius={430}
        color="#ff7a00"
        core="#fff4b8"
        intensity={0.72}
        pulse={0.1}
        pulseSpeed={0.22}
      />
      <LightRays
        name="狮王金芒万丈"
        from={SLAM_AT}
        durationInFrames={98}
        radius={700}
        color="#ffb703"
        accent="#ff4d00"
        rays={22}
        speed={9}
        intensity={0.68}
        seed={19}
      />
      <OrbitRing
        name="烈焰金蓝环 · 后"
        from={SLAM_AT + 1}
        durationInFrames={92}
        radius={276}
        tilt={0.3}
        roll={-15}
        color="#ffaa00"
        core="#ffffff"
        arcs={4}
        speed={10}
        side="back"
      />
      <Flash
        name="闪光 · 狮王降临"
        from={SLAM_AT - 1}
        durationInFrames={16}
        radius={650}
        color="#ffe28a"
        intensity={0.96}
      />
      <Streak
        name="降临横斩电光"
        from={SLAM_AT}
        durationInFrames={20}
        length={760}
        thickness={34}
        color="#ffbe33"
        intensity={0.95}
      />
      <Shockwave
        name="怒震冲击波 · 落地"
        from={SLAM_AT}
        durationInFrames={24}
        radius={560}
        color="#ffb703"
        thickness={64}
        intensity={0.95}
      />
      <Shockwave
        name="怒震冲击波 · 余焰"
        from={SLAM_AT + 4}
        durationInFrames={22}
        radius={460}
        color="#ff3d00"
        thickness={40}
        intensity={0.8}
      />
      <Burst
        name="熔金火星炸裂 · 落地"
        from={SLAM_AT}
        durationInFrames={54}
        count={90}
        kind="spark"
        colors={["#ffffff", "#ffe169", "#ff7b00", "#3a86ff"]}
        size={9}
        speed={34}
        shell={0.5}
        gravity={0.12}
        drag={0.08}
        life={42}
        seed={11}
      />
      {/* 第一声咆哮脉冲 */}
      <SpeedLines
        name="咆哮狂风线 · 第一声"
        from={ROAR_1 - 1}
        durationInFrames={16}
        angle={0}
        count={34}
        color="#ff9900"
        length={380}
        thickness={3.2}
        speed={90}
        intensity={0.55}
        seed={27}
      />
      <Flash
        name="咆哮闪光 · 第一声"
        from={ROAR_1}
        durationInFrames={12}
        y={CY - 10}
        radius={580}
        color="#ffd466"
        intensity={0.86}
      />
      <Shockwave
        name="咆哮音浪 · 第一声"
        from={ROAR_1}
        durationInFrames={24}
        radius={620}
        color="#ff9900"
        thickness={72}
        intensity={0.94}
      />
      <Burst
        name="咆哮火星 · 第一声"
        from={ROAR_1}
        durationInFrames={44}
        count={78}
        kind="ember"
        colors={["#fff1a8", "#ff9e00", "#ff3c00"]}
        size={15}
        speed={32}
        shell={0.58}
        gravity={0.04}
        drag={0.075}
        life={38}
        seed={29}
      />
      {/* 第二声咆哮脉冲 */}
      <SpeedLines
        name="咆哮狂风线 · 第二声"
        from={ROAR_2 - 1}
        durationInFrames={16}
        angle={180}
        count={34}
        color="#ff5500"
        length={380}
        thickness={3.2}
        speed={90}
        intensity={0.55}
        seed={43}
      />
      <Flash
        name="咆哮闪光 · 第二声"
        from={ROAR_2}
        durationInFrames={12}
        y={CY - 10}
        radius={580}
        color="#ffe28a"
        intensity={0.88}
      />
      <Shockwave
        name="咆哮音浪 · 第二声"
        from={ROAR_2}
        durationInFrames={24}
        radius={640}
        color="#ffc300"
        thickness={74}
        intensity={0.95}
      />
      <Burst
        name="咆哮火星 · 第二声"
        from={ROAR_2}
        durationInFrames={40}
        count={82}
        kind="spark"
        colors={["#ffffff", "#ffe066", "#ff6600"]}
        size={9}
        speed={34}
        shell={0.6}
        gravity={0.06}
        drag={0.08}
        life={36}
        seed={47}
      />
      <GiftArt
        name="黄金雄狮"
        from={0}
        durationInFrames={TOTAL}
        gift="lion"
        size={SIZE}
        bloom={0.75}
        float={5}
        sway={1.1}
        shineAt={22}
        shineEvery={32}
        shineFrames={16}
        style={{
          opacity,
          translate: `${shake.x.toFixed(2)}px ${shake.y.toFixed(2)}px`,
          scale,
        }}
      />
      <OrbitRing
        name="烈焰金蓝环 · 前"
        from={SLAM_AT + 1}
        durationInFrames={92}
        radius={276}
        tilt={0.3}
        roll={-15}
        color="#3a86ff"
        core="#ffffff"
        arcs={4}
        speed={10}
        side="front"
      />
      <Drift
        name="熔金火星升腾"
        from={10}
        durationInFrames={104}
        kind="ember"
        colors={["#fff0a6", "#ffaa00", "#ff5500"]}
        count={42}
        size={20}
        speed={7.5}
        sway={24}
        fromY={1180}
        toY={120}
        seed={73}
      />
      <Sparkles
        name="神狮闪耀"
        from={14}
        durationInFrames={98}
        spreadX={330}
        spreadY={370}
        hollow={0.35}
        count={52}
        colors={["#ffffff", "#ffd95e", "#5fa8ff"]}
        size={24}
        seed={61}
      />
    </Stage>
  );
};
