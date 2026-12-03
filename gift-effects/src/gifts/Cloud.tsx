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
import { CY } from "../stage";

/*
 * 七彩祥云（Cloud）：
 * 晴空云朵伴柔雾悠然飘入 → 金月生辉 + 天空降下晶莹水滴与七彩幻影气泡 → 梦幻晴雨奇缘。
 */

const TOTAL = 100;
const SIZE = 345;
const ARRIVE = 18;

export const Cloud: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = popInScale(frame, 0, 20, 0.32, 0.14);
  const dx = lerp(-170, 0, easeOutCubic(clamp(frame / ARRIVE)));
  const opacity = artAlpha(frame, TOTAL, 5, 14);

  return (
    <Stage>
      <Wash
        name="晴空极光天幕"
        from={0}
        durationInFrames={TOTAL}
        top="#124e82"
        bottom="#081230"
        strength={0.44}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#071026"
        strength={0.48}
      />
      <Glow
        name="祥云天青金月晕"
        from={4}
        durationInFrames={90}
        radius={410}
        color="#40c4ff"
        core="#fff4cf"
        intensity={0.62}
      />
      <LightRays
        name="云隙七彩霞光"
        from={ARRIVE - 4}
        durationInFrames={80}
        radius={650}
        color="#66d9ff"
        accent="#ff99cc"
        rays={18}
        speed={5.5}
        intensity={0.5}
        seed={23}
      />
      <Mist
        name="蓬松云雾 · 后层"
        from={2}
        durationInFrames={94}
        y={CY + 70}
        spread={170}
        color="#dff6ff"
        count={16}
        size={195}
        intensity={0.36}
        speed={1.2}
        seed={11}
        blur={22}
      />
      <OrbitRing
        name="彩虹双弧 · 后"
        from={ARRIVE}
        durationInFrames={74}
        radius={254}
        tilt={0.3}
        roll={-12}
        color="#40c4ff"
        core="#ffffff"
        arcs={3}
        speed={6.5}
        side="back"
      />
      <Flash
        name="金月微光闪烁"
        from={ARRIVE - 1}
        durationInFrames={14}
        radius={540}
        color="#d9f4ff"
        intensity={0.82}
      />
      <Shockwave
        name="晴空彩环"
        from={ARRIVE}
        durationInFrames={24}
        radius={480}
        color="#66e0ff"
        thickness={46}
        intensity={0.8}
      />
      <Shockwave
        name="暮霞彩环"
        from={ARRIVE + 5}
        durationInFrames={22}
        radius={410}
        color="#ff8ac8"
        thickness={34}
        intensity={0.7}
      />
      <Burst
        name="幻彩泡泡与星雨迸发"
        from={ARRIVE}
        durationInFrames={54}
        count={54}
        kind="bubble"
        colors={["#64e8ff", "#ff8ac8", "#ffe066", "#b388ff"]}
        size={34}
        speed={22}
        shell={0.44}
        gravity={0.08}
        drag={0.055}
        life={48}
        sway={14}
        seed={34}
      />
      <GiftArt
        name="七彩祥云"
        from={0}
        durationInFrames={TOTAL}
        gift="cloud"
        size={SIZE}
        bloom={0.58}
        float={7.5}
        sway={1.4}
        shineAt={22}
        shineEvery={38}
        shineFrames={16}
        style={{
          opacity,
          translate: `${dx.toFixed(2)}px 0px`,
          scale,
        }}
      />
      <OrbitRing
        name="彩虹双弧 · 前"
        from={ARRIVE}
        durationInFrames={74}
        radius={254}
        tilt={0.3}
        roll={-12}
        color="#ff80ab"
        core="#ffffff"
        arcs={3}
        speed={6.5}
        side="front"
      />
      {/* 云底落下的冰晶水滴与七彩气泡雨 */}
      <Drift
        name="云底冰晶雨滴"
        from={10}
        durationInFrames={86}
        kind="drop"
        colors={["#6eeaff", "#40c4ff", "#e0f7ff"]}
        count={36}
        size={24}
        speed={7.6}
        sway={14}
        xMin={130}
        xMax={590}
        fromY={CY + 30}
        toY={1280}
        seed={45}
      />
      <Drift
        name="七彩云间小星星"
        from={14}
        durationInFrames={82}
        kind="star"
        colors={["#ffffff", "#ffd740", "#ff80ab", "#64e8ff"]}
        count={30}
        size={24}
        speed={5.5}
        sway={26}
        fromY={-40}
        toY={1240}
        seed={56}
      />
      <Sparkles
        name="祥云霓虹星光"
        from={14}
        durationInFrames={80}
        spreadX={320}
        spreadY={350}
        hollow={0.35}
        count={46}
        colors={["#ffffff", "#7ae8ff", "#ff9cd2", "#ffe27a"]}
        size={22}
        seed={67}
      />
    </Stage>
  );
};
