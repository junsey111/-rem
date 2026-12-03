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
import { CY } from "../stage";

/*
 * 战鼓雷鸣（Drum）：
 * 战鼓重落定阵 → 三记大鼓节拍与收尾连击鼓点（每击都引发鼓面形变、镜头震颤、猩红音波冲击环与漫天金火）。
 */

const TOTAL = 105;
const SIZE = 355;
const BEAT_1 = 14;
const BEAT_2 = 34;
const BEAT_3 = 54;
const BEAT_4 = 70;
const BEAT_5 = 78;
const BEATS = [BEAT_1, BEAT_2, BEAT_3, BEAT_4, BEAT_5] as const;

export const Drum: React.FC = () => {
  const frame = useCurrentFrame();
  const baseScale = popInScale(frame, 0, BEAT_1, 0.32, 0.16);
  const pulse = pulseBeats(frame, BEATS, 0.13, 2, 12);
  const shake = impactShake(frame, BEATS, 11, 10);
  // 鼓槌震面时略微压扁再弹起
  const squashX = 1 + pulse * 0.75;
  const squashY = 1 - pulse * 0.42;
  const scale = `${(baseScale * squashX).toFixed(3)} ${(baseScale * squashY).toFixed(3)}`;
  const opacity = artAlpha(frame, TOTAL, 4, 14);

  return (
    <Stage>
      <Wash
        name="战鼓赤金战场幕"
        from={0}
        durationInFrames={TOTAL}
        top="#6e071d"
        bottom="#140207"
        strength={0.48}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#180207"
        strength={0.58}
      />
      <SpeedLines
        name="战鼓震屏冲击线"
        from={BEAT_1 - 2}
        durationInFrames={22}
        angle={0}
        count={28}
        color="#ffd45e"
        length={360}
        thickness={3}
        speed={76}
        intensity={0.52}
        seed={14}
      />
      <Glow
        name="战鼓赤金神光"
        from={6}
        durationInFrames={92}
        radius={410}
        color="#ff2442"
        core="#ffe49e"
        intensity={0.72}
        pulse={0.1}
        pulseSpeed={0.32}
      />
      <LightRays
        name="荣耀金色光束"
        from={BEAT_1}
        durationInFrames={82}
        radius={660}
        color="#ff3355"
        accent="#ffd166"
        rays={20}
        speed={10}
        intensity={0.62}
        seed={26}
      />
      <OrbitRing
        name="战鼓声浪环 · 后"
        from={BEAT_1}
        durationInFrames={78}
        radius={268}
        tilt={0.32}
        roll={-10}
        color="#ff3b5c"
        core="#ffffff"
        arcs={3}
        speed={10.5}
        side="back"
      />
      {/* 五段节奏鼓点冲击波 */}
      <Flash
        name="鼓点闪光 · 第一击"
        from={BEAT_1 - 1}
        durationInFrames={12}
        radius={580}
        color="#ffe28a"
        intensity={0.92}
      />
      <Shockwave
        name="鼓点音波 · 第一击"
        from={BEAT_1}
        durationInFrames={22}
        radius={520}
        color="#ff2e55"
        thickness={56}
        intensity={0.92}
      />
      <Streak
        name="音浪横光 · 第一击"
        from={BEAT_1}
        durationInFrames={16}
        length={740}
        thickness={28}
        color="#ffd166"
        intensity={0.9}
      />
      <Shockwave
        name="鼓点音波 · 第二击"
        from={BEAT_2}
        durationInFrames={20}
        radius={500}
        color="#ffd166"
        thickness={50}
        intensity={0.86}
      />
      <Burst
        name="震鼓金火 · 第二击"
        from={BEAT_2}
        durationInFrames={36}
        count={48}
        kind="spark"
        colors={["#ffffff", "#ffe066", "#ff3b5c"]}
        size={8}
        speed={30}
        shell={0.6}
        gravity={0.08}
        drag={0.08}
        life={30}
        seed={31}
      />
      <Shockwave
        name="鼓点音波 · 第三击"
        from={BEAT_3}
        durationInFrames={20}
        radius={530}
        color="#ff2e55"
        thickness={54}
        intensity={0.9}
      />
      <Flash
        name="鼓点闪光 · 连击爆音"
        from={BEAT_4}
        durationInFrames={16}
        radius={620}
        color="#ffd873"
        intensity={0.92}
      />
      <Shockwave
        name="连击音波 · 第四击"
        from={BEAT_4}
        durationInFrames={18}
        radius={490}
        color="#00e5ff"
        thickness={46}
        intensity={0.85}
      />
      <Shockwave
        name="压轴音波 · 第五击"
        from={BEAT_5}
        durationInFrames={22}
        radius={580}
        color="#ffd166"
        thickness={60}
        intensity={0.95}
      />
      <Burst
        name="全向金红礼花 · 第一击"
        from={BEAT_1}
        durationInFrames={46}
        count={68}
        kind="spark"
        colors={["#ffffff", "#ffd166", "#ff3355", "#5ce1ff"]}
        size={8.5}
        speed={32}
        shell={0.55}
        gravity={0.12}
        drag={0.08}
        life={38}
        seed={18}
      />
      <Burst
        name="战鼓彩纸 · 压轴"
        from={BEAT_4}
        durationInFrames={40}
        count={60}
        kind="confetti"
        colors={["#ffd166", "#ff2e55", "#00e5ff", "#ffffff"]}
        size={18}
        speed={28}
        shell={0.44}
        gravity={0.2}
        drag={0.06}
        life={36}
        sway={12}
        seed={52}
      />
      <GiftArt
        name="庆典战鼓"
        from={0}
        durationInFrames={TOTAL}
        gift="drum"
        size={SIZE}
        bloom={0.7}
        float={4}
        sway={0.8}
        shineAt={BEAT_1 + 4}
        shineEvery={32}
        shineFrames={16}
        style={{
          opacity,
          translate: `${shake.x.toFixed(2)}px ${shake.y.toFixed(2)}px`,
          scale,
        }}
      />
      <OrbitRing
        name="战鼓声浪环 · 前"
        from={BEAT_1}
        durationInFrames={78}
        radius={268}
        tilt={0.32}
        roll={-10}
        color="#ffd166"
        core="#ffffff"
        arcs={3}
        speed={10.5}
        side="front"
      />
      <Drift
        name="庆典炽热火星"
        from={8}
        durationInFrames={92}
        kind="ember"
        colors={["#ffe066", "#ff3b5c", "#ffffff"]}
        count={34}
        size={18}
        speed={7.2}
        sway={22}
        fromY={CY + 460}
        toY={130}
        seed={77}
      />
      <Sparkles
        name="鼓面金芒"
        from={BEAT_1}
        durationInFrames={82}
        spreadX={320}
        spreadY={350}
        hollow={0.35}
        count={48}
        colors={["#ffffff", "#ffd166", "#ff6b8b"]}
        size={22}
        seed={44}
      />
    </Stage>
  );
};
