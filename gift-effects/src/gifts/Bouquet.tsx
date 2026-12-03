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
  Streak,
  Swirl,
  Vignette,
  Wash,
} from "../fx";
import { clamp, easeOutCubic, lerp } from "../lib/math";
import { artAlpha, popInScale } from "../lib/pose";

/*
 * 倾心花束 / 桃花运（Bouquet）：
 * 粉金繁花由下温柔托起盛放 → 双层桃花与花瓣螺旋漫卷 → 漫天花瓣香雨倾泻全屏。
 */

const TOTAL = 110;
const SIZE = 355;
const BLOOM = 18;

export const Bouquet: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 1, 22, 0.3, 0.16);
  const dy = lerp(120, 0, easeOutCubic(clamp(frame / 20)));
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="桃花粉金氛围幕"
        from={0}
        durationInFrames={TOTAL}
        top="#5e133b"
        bottom="#150410"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#170412"
        strength={0.5}
      />
      <Glow
        name="花束柔粉光晕"
        from={6}
        durationInFrames={98}
        radius={410}
        color="#ff5ea8"
        core="#fff1cc"
        intensity={0.64}
      />
      <LightRays
        name="春风暖阳放射光"
        from={BLOOM - 3}
        durationInFrames={86}
        radius={650}
        color="#ff85bc"
        accent="#ffe08a"
        rays={18}
        speed={6}
        intensity={0.52}
        seed={19}
      />
      <OrbitRing
        name="金丝玫瑰环 · 后"
        from={BLOOM}
        durationInFrames={82}
        radius={262}
        tilt={0.32}
        roll={-12}
        color="#ff77b7"
        core="#fff4cc"
        arcs={2}
        speed={6.5}
        side="back"
      />
      <Swirl
        name="桃花旋风 · 后"
        from={BLOOM - 3}
        durationInFrames={86}
        radius={220}
        radiusEnd={260}
        tilt={0.34}
        band={165}
        count={40}
        kind="blossom"
        colors={["#ff69b4", "#ffa6cf", "#ffe4f0", "#ffd166"]}
        size={28}
        speed={4.5}
        rise={-0.55}
        side="back"
        seed={31}
      />
      <Flash
        name="花开瞬间闪光"
        from={BLOOM - 1}
        durationInFrames={14}
        radius={560}
        color="#ffe0ee"
        intensity={0.86}
      />
      <Streak
        name="花束金色高光"
        from={BLOOM}
        durationInFrames={20}
        length={680}
        thickness={22}
        color="#ff99cc"
        intensity={0.84}
      />
      <Shockwave
        name="芬芳冲击波"
        from={BLOOM}
        durationInFrames={24}
        radius={490}
        color="#ff6eb4"
        thickness={48}
        intensity={0.82}
      />
      <Burst
        name="五瓣桃花喷涌"
        from={BLOOM}
        durationInFrames={58}
        count={70}
        kind="blossom"
        colors={["#ff5fa2", "#ff9ccc", "#ffe0ed", "#ffd166"]}
        size={26}
        speed={24}
        shell={0.4}
        gravity={0.14}
        drag={0.058}
        life={52}
        sway={18}
        seed={42}
      />
      <GiftArt
        name="桃花花束"
        from={0}
        durationInFrames={TOTAL}
        gift="bouquet"
        size={SIZE}
        bloom={0.64}
        float={6}
        sway={1.5}
        shineAt={24}
        shineEvery={38}
        shineFrames={18}
        style={{
          opacity,
          translate: `0px ${dy.toFixed(2)}px`,
          scale,
        }}
      />
      <OrbitRing
        name="金丝玫瑰环 · 前"
        from={BLOOM}
        durationInFrames={82}
        radius={262}
        tilt={0.32}
        roll={-12}
        color="#ffd166"
        core="#ffffff"
        arcs={2}
        speed={6.5}
        side="front"
      />
      <Swirl
        name="桃花旋风 · 前"
        from={BLOOM - 3}
        durationInFrames={86}
        radius={220}
        radiusEnd={260}
        tilt={0.34}
        band={165}
        count={34}
        kind="blossom"
        colors={["#ff69b4", "#ffa6cf", "#ffe4f0", "#ffd166"]}
        size={28}
        speed={4.5}
        rise={-0.55}
        side="front"
        seed={31}
      />
      <Drift
        name="漫天花瓣雨"
        from={12}
        durationInFrames={92}
        kind="petal"
        colors={["#ff4d94", "#ff8fc2", "#ffd6ea", "#ff7043"]}
        count={42}
        size={27}
        speed={6.4}
        wind={1.2}
        sway={30}
        fromY={-60}
        toY={1260}
        seed={53}
      />
      <Sparkles
        name="花间星光"
        from={16}
        durationInFrames={86}
        spreadX={330}
        spreadY={370}
        hollow={0.34}
        count={52}
        colors={["#ffffff", "#ffe28a", "#ffb3d9"]}
        size={22}
        seed={67}
      />
    </Stage>
  );
};
