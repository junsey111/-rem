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
  Stage,
  Swirl,
  Vignette,
  Wash,
} from "../fx";
import { artAlpha, popInScale, pulseBeats } from "../lib/pose";

/*
 * 心动泡泡（Heart）：
 * Q弹入场 + 两轮真实“扑通-扑通”双连心跳律动 → 粉紫冲击波扩散，幻彩泡泡与光泽爱心漫天上浮。
 */

const TOTAL = 96;
const SIZE = 335;
const BEAT_A1 = 16;
const BEAT_A2 = 25;
const BEAT_B1 = 50;
const BEAT_B2 = 59;

export const Heart: React.FC = () => {
  const frame = useCurrentFrame();
  const baseScale = popInScale(frame, 0, 18, 0.25, 0.2);
  const beat = pulseBeats(frame, [BEAT_A1, BEAT_A2, BEAT_B1, BEAT_B2], 0.14, 2, 10);
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="霓虹心动粉紫幕"
        from={0}
        durationInFrames={TOTAL}
        top="#5c0d57"
        bottom="#12041c"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#14031c"
        strength={0.48}
      />
      <Glow
        name="心动粉色霓虹晕"
        from={4}
        durationInFrames={86}
        radius={395}
        color="#ff2e8b"
        core="#ffe3f5"
        intensity={0.68}
        pulse={0.11}
        pulseSpeed={0.34}
      />
      <LightRays
        name="梦幻粉紫光束"
        from={12}
        durationInFrames={76}
        radius={600}
        color="#ff5ea8"
        accent="#b366ff"
        rays={16}
        speed={7}
        intensity={0.48}
        seed={14}
      />
      <OrbitRing
        name="粉紫霓虹环 · 后"
        from={BEAT_A1}
        durationInFrames={72}
        radius={246}
        tilt={0.3}
        roll={14}
        color="#ff4da6"
        core="#ffffff"
        arcs={2}
        speed={7.5}
        side="back"
      />
      <Swirl
        name="幻彩泡泡圈 · 后"
        from={14}
        durationInFrames={76}
        radius={205}
        radiusEnd={255}
        tilt={0.34}
        band={165}
        count={32}
        kind="bubble"
        colors={["#ff7ac6", "#c47dff", "#7cf5ff"]}
        size={30}
        speed={4.4}
        rise={-0.6}
        side="back"
        seed={21}
      />
      {/* 扑通-扑通 心跳波纹 */}
      <Flash
        name="心跳闪光 · 一波"
        from={BEAT_A1 - 1}
        durationInFrames={14}
        radius={540}
        color="#ffd4ec"
        intensity={0.85}
      />
      <Shockwave
        name="心跳波纹 · 第一下"
        from={BEAT_A1}
        durationInFrames={20}
        radius={460}
        color="#ff2e8b"
        thickness={46}
        intensity={0.85}
      />
      <Shockwave
        name="心跳波纹 · 第二下"
        from={BEAT_A2}
        durationInFrames={20}
        radius={510}
        color="#d966ff"
        thickness={42}
        intensity={0.78}
      />
      <Flash
        name="心跳闪光 · 二波"
        from={BEAT_B1 - 1}
        durationInFrames={14}
        radius={520}
        color="#ffdbf0"
        intensity={0.78}
      />
      <Shockwave
        name="心跳波纹 · 第三下"
        from={BEAT_B1}
        durationInFrames={20}
        radius={460}
        color="#ff4da6"
        thickness={46}
        intensity={0.82}
      />
      <Shockwave
        name="心跳波纹 · 第四下"
        from={BEAT_B2}
        durationInFrames={20}
        radius={520}
        color="#64ffda"
        thickness={40}
        intensity={0.75}
      />
      <Burst
        name="泡泡与爱心迸发"
        from={BEAT_A1}
        durationInFrames={54}
        count={60}
        kind="bubble"
        colors={["#ff69b4", "#b388ff", "#64ffda"]}
        size={34}
        speed={24}
        shell={0.44}
        gravity={-0.06}
        drag={0.055}
        life={48}
        sway={14}
        seed={32}
      />
      <GiftArt
        name="心动泡泡"
        from={0}
        durationInFrames={TOTAL}
        gift="heart"
        size={SIZE}
        bloom={0.7}
        float={7}
        sway={1.6}
        shineAt={18}
        shineEvery={34}
        shineFrames={16}
        style={{
          opacity,
          scale: baseScale + beat,
        }}
      />
      <OrbitRing
        name="粉紫霓虹环 · 前"
        from={BEAT_A1}
        durationInFrames={72}
        radius={246}
        tilt={0.3}
        roll={14}
        color="#64ffda"
        core="#ffffff"
        arcs={2}
        speed={7.5}
        side="front"
      />
      <Swirl
        name="幻彩泡泡圈 · 前"
        from={14}
        durationInFrames={76}
        radius={205}
        radiusEnd={255}
        tilt={0.34}
        band={165}
        count={26}
        kind="bubble"
        colors={["#ff7ac6", "#c47dff", "#7cf5ff"]}
        size={30}
        speed={4.4}
        rise={-0.6}
        side="front"
        seed={21}
      />
      <Drift
        name="心动爱心上浮"
        from={8}
        durationInFrames={82}
        kind="heart"
        colors={["#ff3d9a", "#ff88c8", "#e080ff"]}
        count={34}
        size={32}
        speed={6.4}
        sway={30}
        fromY={1140}
        toY={120}
        seed={43}
      />
      <Sparkles
        name="幻彩星点"
        from={14}
        durationInFrames={74}
        spreadX={310}
        spreadY={350}
        hollow={0.34}
        count={46}
        colors={["#ffffff", "#ff8ac8", "#80ffea"]}
        size={22}
        seed={54}
      />
    </Stage>
  );
};
