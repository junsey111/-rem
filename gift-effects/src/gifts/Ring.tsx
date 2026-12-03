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
import { CX, CY } from "../stage";

/*
 * 璀璨钻戒（Ring）：
 * 浪漫圣光照亮指环 → 钻戒优雅旋转定格，精准在戒面主钻处迸发冰蓝星芒与交叉火彩光束 → 碎钻与粉心环绕飞舞。
 */

const TOTAL = 110;
const SIZE = 345;
const ARRIVE = 20;
/** 主钻火彩中心坐标（ring.png 顶部正中偏上） */
const STONE_X = CX - 6;
const STONE_Y = CY - SIZE * 0.27;

export const Ring: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 1, 22, 0.3, 0.16);
  const rotateDeg = lerp(-22, 0, easeOutExpo(clamp(frame / 24)));
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="浪漫紫粉幕布"
        from={0}
        durationInFrames={TOTAL}
        top="#471654"
        bottom="#0d0418"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#12041c"
        strength={0.55}
      />
      <Beam
        name="求婚聚光灯"
        from={0}
        durationInFrames={TOTAL}
        topWidth={130}
        bottomWidth={520}
        length={880}
        color="#ffd4f0"
        intensity={0.54}
        fadeIn={8}
        fadeOut={14}
      />
      <Glow
        name="戒面粉蓝霓虹辉"
        from={6}
        durationInFrames={98}
        y={CY - 20}
        radius={400}
        color="#ff78c4"
        core="#e6fbff"
        intensity={0.64}
      />
      <LightRays
        name="主钻火彩放射光"
        from={ARRIVE - 4}
        durationInFrames={86}
        x={STONE_X}
        y={STONE_Y}
        radius={640}
        color="#8ce8ff"
        accent="#ffd1ea"
        rays={18}
        speed={6}
        intensity={0.56}
        seed={14}
      />
      <OrbitRing
        name="铂金玫瑰星环 · 后"
        from={ARRIVE}
        durationInFrames={82}
        radius={255}
        tilt={0.3}
        roll={-16}
        color="#ff8ac8"
        core="#ffffff"
        arcs={2}
        speed={6.5}
        side="back"
      />
      <Swirl
        name="碎钻星旋 · 后"
        from={ARRIVE - 2}
        durationInFrames={84}
        radius={210}
        radiusEnd={250}
        tilt={0.34}
        band={150}
        count={34}
        kind="shard"
        colors={["#a8f1ff", "#ffc2e2", "#ffffff"]}
        size={20}
        speed={4.4}
        rise={-0.35}
        side="back"
        seed={27}
      />
      <Flash
        name="主钻火彩暴闪"
        from={ARRIVE - 1}
        durationInFrames={16}
        x={STONE_X}
        y={STONE_Y}
        radius={560}
        color="#dffaff"
        intensity={0.95}
      />
      <Streak
        name="钻石星芒横线"
        from={ARRIVE}
        durationInFrames={22}
        x={STONE_X}
        y={STONE_Y}
        length={640}
        thickness={24}
        color="#9ef2ff"
        intensity={0.95}
        angle={12}
      />
      <Streak
        name="钻石星芒斜线"
        from={ARRIVE + 1}
        durationInFrames={22}
        x={STONE_X}
        y={STONE_Y}
        length={520}
        thickness={18}
        color="#ff9fd3"
        intensity={0.85}
        angle={-48}
      />
      <Shockwave
        name="浪漫冲击波 · 冰钻"
        from={ARRIVE}
        durationInFrames={24}
        x={STONE_X}
        y={STONE_Y}
        radius={470}
        color="#8deeff"
        thickness={48}
        intensity={0.88}
      />
      <Shockwave
        name="浪漫冲击波 · 玫瑰金"
        from={ARRIVE + 4}
        durationInFrames={24}
        radius={440}
        color="#ff85c2"
        thickness={36}
        intensity={0.72}
      />
      <Burst
        name="碎钻火彩喷发"
        from={ARRIVE}
        durationInFrames={54}
        x={STONE_X}
        y={STONE_Y}
        count={70}
        kind="shard"
        colors={["#b5f4ff", "#ffffff", "#ff9cd2", "#ffe69e"]}
        size={21}
        speed={24}
        shell={0.48}
        gravity={0.11}
        drag={0.07}
        life={46}
        seed={39}
      />
      <GiftArt
        name="璀璨钻戒"
        from={0}
        durationInFrames={TOTAL}
        gift="ring"
        size={SIZE}
        bloom={0.72}
        float={6.5}
        sway={1.4}
        shineAt={22}
        shineEvery={32}
        shineFrames={16}
        style={{
          opacity,
          rotate: `${rotateDeg.toFixed(2)}deg`,
          scale,
        }}
      />
      <OrbitRing
        name="铂金玫瑰星环 · 前"
        from={ARRIVE}
        durationInFrames={82}
        radius={255}
        tilt={0.3}
        roll={-16}
        color="#88ecff"
        core="#ffffff"
        arcs={2}
        speed={6.5}
        side="front"
      />
      <Swirl
        name="碎钻星旋 · 前"
        from={ARRIVE - 2}
        durationInFrames={84}
        radius={210}
        radiusEnd={250}
        tilt={0.34}
        band={150}
        count={28}
        kind="shard"
        colors={["#a8f1ff", "#ffc2e2", "#ffffff"]}
        size={20}
        speed={4.4}
        rise={-0.35}
        side="front"
        seed={27}
      />
      <Drift
        name="浪漫粉心飘升"
        from={14}
        durationInFrames={88}
        kind="heart"
        colors={["#ff66ad", "#ffa3d1", "#ffffff"]}
        count={28}
        size={30}
        speed={5.8}
        sway={28}
        fromY={1080}
        toY={130}
        seed={53}
      />
      <Sparkles
        name="主钻持续星闪"
        from={14}
        durationInFrames={88}
        x={STONE_X}
        y={STONE_Y}
        spreadX={250}
        spreadY={260}
        hollow={0.18}
        count={54}
        colors={["#ffffff", "#9ef2ff", "#ffb3dc"]}
        size={26}
        seed={62}
      />
    </Stage>
  );
};
