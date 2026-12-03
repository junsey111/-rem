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
  Vignette,
  Wash,
} from "../fx";
import { clamp, easeOutBack, lerp } from "../lib/math";
import { artAlpha } from "../lib/pose";

/*
 * 甜蜜甜甜圈（Donut）：
 * 甜甜圈伴随活泼360°旋转滚入弹性定格 → 彩虹糖针、彩纸糖霜大爆发 → 五彩糖果雨漫天撒落。
 */

const TOTAL = 96;
const SIZE = 335;
const POP_AT = 18;

export const Donut: React.FC = () => {
  const frame = useCurrentFrame();
  const t = easeOutBack(clamp(frame / POP_AT), 1.25);
  const rot = lerp(-360, 0, clamp(frame / POP_AT));
  const scale = lerp(0.24, 1, t);
  const opacity = artAlpha(frame, TOTAL, 4, 14);

  return (
    <Stage>
      <Wash
        name="糖果霓虹幕"
        from={0}
        durationInFrames={TOTAL}
        top="#5c1151"
        bottom="#100622"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#120521"
        strength={0.48}
      />
      <Glow
        name="粉蓝糖霜晕"
        from={4}
        durationInFrames={86}
        radius={390}
        color="#ff4081"
        core="#d9fbff"
        intensity={0.62}
      />
      <LightRays
        name="彩虹糖果光束"
        from={POP_AT - 3}
        durationInFrames={76}
        radius={620}
        color="#ff6eb4"
        accent="#4eeaff"
        rays={18}
        speed={9}
        intensity={0.5}
        seed={22}
      />
      <OrbitRing
        name="糖霜彩环 · 后"
        from={POP_AT}
        durationInFrames={70}
        radius={246}
        tilt={0.32}
        roll={16}
        color="#ff4081"
        core="#ffffff"
        arcs={3}
        speed={8.5}
        side="back"
      />
      <Flash
        name="糖霜定格闪光"
        from={POP_AT - 1}
        durationInFrames={14}
        radius={540}
        color="#ffe0f2"
        intensity={0.86}
      />
      <Streak
        name="彩虹拉丝高光"
        from={POP_AT}
        durationInFrames={18}
        length={640}
        thickness={22}
        color="#00e5ff"
        intensity={0.84}
      />
      <Shockwave
        name="糖霜波纹 · 草莓粉"
        from={POP_AT}
        durationInFrames={22}
        radius={470}
        color="#ff4081"
        thickness={48}
        intensity={0.85}
      />
      <Shockwave
        name="糖霜波纹 · 薄荷青"
        from={POP_AT + 4}
        durationInFrames={20}
        radius={400}
        color="#00e5ff"
        thickness={34}
        intensity={0.75}
      />
      <Burst
        name="五彩糖针炸裂"
        from={POP_AT}
        durationInFrames={58}
        count={86}
        kind="sprinkle"
        colors={["#ff4081", "#00e5ff", "#ffea00", "#69f0ae", "#ffffff"]}
        size={20}
        speed={26}
        shell={0.42}
        gravity={0.18}
        drag={0.055}
        life={50}
        sway={14}
        seed={31}
      />
      <Burst
        name="甜蜜彩纸飞溅"
        from={POP_AT + 2}
        durationInFrames={50}
        count={36}
        kind="confetti"
        colors={["#ff52a8", "#ffd740", "#40e0ff", "#69f0ae"]}
        size={18}
        speed={22}
        shell={0.48}
        gravity={0.16}
        drag={0.06}
        life={44}
        seed={42}
      />
      <GiftArt
        name="甜蜜甜甜圈"
        from={0}
        durationInFrames={TOTAL}
        gift="donut"
        size={SIZE}
        bloom={0.6}
        float={7}
        sway={1.8}
        shineAt={22}
        shineFrames={16}
        style={{
          opacity,
          rotate: `${rot.toFixed(2)}deg`,
          scale,
        }}
      />
      <OrbitRing
        name="糖霜彩环 · 前"
        from={POP_AT}
        durationInFrames={70}
        radius={246}
        tilt={0.32}
        roll={16}
        color="#00e5ff"
        core="#ffffff"
        arcs={3}
        speed={8.5}
        side="front"
      />
      <Drift
        name="彩虹糖针雨"
        from={10}
        durationInFrames={80}
        kind="sprinkle"
        colors={["#ff4081", "#00e5ff", "#ffea00", "#69f0ae", "#ea80fc"]}
        count={48}
        size={21}
        speed={6.8}
        sway={28}
        fromY={-60}
        toY={1260}
        seed={53}
      />
      <Sparkles
        name="糖霜星点"
        from={14}
        durationInFrames={74}
        spreadX={310}
        spreadY={350}
        hollow={0.34}
        count={46}
        colors={["#ffffff", "#ff85c0", "#7cf5ff", "#ffe066"]}
        size={22}
        seed={64}
      />
    </Stage>
  );
};
