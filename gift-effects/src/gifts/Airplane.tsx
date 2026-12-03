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
  Ribbon,
  Shockwave,
  Sparkles,
  SpeedLines,
  Stage,
  Streak,
  Trail,
  Vignette,
  Wash,
  type PathFn,
} from "../fx";
import {
  clamp,
  DEG,
  easeInOutSine,
  easeOutBack,
  lerp,
} from "../lib/math";
import { bezier2, bezier2Angle } from "../lib/path";
import { artAlpha } from "../lib/pose";
import { CX, CY } from "../stage";

/*
 * 浪漫专机（Airplane）：
 * 右上高空俯冲切入 → 优雅拉平悬停在爱意舞台中央 → 加速朝左下掠出屏幕。
 * 机身朝向图内置为朝左下（约 152°），所有曲线切线与机尾航迹严格对齐真实机身方向。
 */

const TOTAL = 120;
const SIZE = 350;
/** airplane.png 机头朝左下（约 152°） */
const ART_ANGLE = 152 * DEG;
/** 机身尾部喷流/翼尖航迹中心到礼物中心的距离 */
const TAIL_DIST = SIZE * 0.25;

const ENTER_AT = 4;
const ENTER_FRAMES = 26;
const ARRIVE = 20;
const BANK_AT = 80;
const EXIT_AT = 88;
const EXIT_FRAMES = 22;

const HOME = { x: CX, y: CY };
const ENTER_FROM = { x: 860, y: -180 };
const ENTER_VIA = { x: CX + 220, y: CY - 140 };
const BANK_BACK = {
  x: CX - Math.cos(ART_ANGLE) * 34,
  y: CY - Math.sin(ART_ANGLE) * 34,
};
const EXIT_VIA = {
  x: CX + Math.cos(ART_ANGLE) * 230,
  y: CY + Math.sin(ART_ANGLE) * 230,
};
const EXIT_TO = { x: -240, y: 1180 };

const airplanePose = (frame: number) => {
  if (frame < BANK_AT) {
    const t = easeOutBack((frame - ENTER_AT) / ENTER_FRAMES, 1.05);
    const p = bezier2(ENTER_FROM, ENTER_VIA, HOME, t);
    return {
      x: p.x,
      y: p.y,
      angle: bezier2Angle(ENTER_FROM, ENTER_VIA, HOME, t),
      scale: lerp(0.45, 1, clamp(t)),
    };
  }
  if (frame < EXIT_AT) {
    // 起飞前轻轻仰首蓄势
    const k = easeInOutSine((frame - BANK_AT) / (EXIT_AT - BANK_AT));
    return {
      x: lerp(HOME.x, BANK_BACK.x, k),
      y: lerp(HOME.y, BANK_BACK.y, k),
      angle: ART_ANGLE - k * 6 * DEG,
      scale: lerp(1, 0.96, k),
    };
  }
  const t = Math.pow(clamp((frame - EXIT_AT) / EXIT_FRAMES), 2.3);
  const p = bezier2(BANK_BACK, EXIT_VIA, EXIT_TO, t);
  return {
    x: p.x,
    y: p.y,
    angle: bezier2Angle(BANK_BACK, EXIT_VIA, EXIT_TO, t),
    scale: lerp(0.96, 0.72, t),
  };
};

/** 机尾发动机中心（航迹、星尘从机尾向后拉出） */
const jetExhaust: PathFn = (frame) => {
  const pose = airplanePose(frame);
  const d = TAIL_DIST * pose.scale;
  return {
    x: pose.x - Math.cos(pose.angle) * d,
    y: pose.y - Math.sin(pose.angle) * d,
    angle: pose.angle,
  };
};

export const Airplane: React.FC = () => {
  const frame = useCurrentFrame();
  const pose = airplanePose(frame);
  const opacity = artAlpha(frame, TOTAL, 4, 8);

  return (
    <Stage>
      <Wash
        name="夜空氛围罩"
        from={0}
        durationInFrames={TOTAL}
        top="#2b125a"
        bottom="#080417"
        strength={0.34}
      />
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={TOTAL}
        color="#0b041f"
        strength={0.5}
      />
      <SpeedLines
        name="高空速度线 · 俯冲"
        from={0}
        durationInFrames={28}
        angle={-28}
        count={24}
        color="#ff8ac8"
        length={360}
        thickness={2.6}
        speed={58}
        intensity={0.42}
        seed={14}
      />
      <Glow
        name="浪漫粉蓝光晕"
        from={12}
        durationInFrames={94}
        radius={410}
        color="#ff4ea3"
        core="#c9f4ff"
        intensity={0.58}
      />
      <LightRays
        name="高空霞光放射束"
        from={15}
        durationInFrames={90}
        radius={650}
        color="#ff7ac3"
        accent="#7ae8ff"
        rays={18}
        speed={8}
        intensity={0.48}
        seed={7}
      />
      <OrbitRing
        name="玫瑰金航道环 · 后"
        from={ARRIVE}
        durationInFrames={72}
        radius={268}
        tilt={0.28}
        roll={-16}
        color="#ff77b7"
        core="#ffffff"
        arcs={2}
        speed={7.5}
        side="back"
      />
      <Ribbon
        name="粉紫高空航迹光带"
        from={0}
        durationInFrames={TOTAL}
        path={jetExhaust}
        length={14}
        thickness={68}
        color="#ff5ea8"
        core="#e8f9ff"
        offset={-4}
        kick={10}
        intensity={0.92}
        blur={4}
        fadeIn={3}
        fadeOut={6}
      />
      <Trail
        name="引擎尾流 · 星尘"
        from={0}
        durationInFrames={TOTAL}
        path={jetExhaust}
        start={ENTER_AT}
        end={110}
        rate={2.4}
        kind="spark"
        colors={["#ffffff", "#8deaff", "#ff6eb4", "#ffe49e"]}
        size={6.5}
        life={26}
        offset={6}
        jitter={28}
        kick={13}
        drag={0.06}
        gravity={0.04}
        grow={0.45}
        seed={21}
      />
      <Flash
        name="闪光 · 亮相"
        from={ARRIVE - 1}
        durationInFrames={15}
        radius={560}
        color="#ffd4eb"
        intensity={0.82}
      />
      <Streak
        name="横向高光拉丝"
        from={ARRIVE}
        durationInFrames={20}
        length={700}
        thickness={24}
        color="#ff8fd0"
        intensity={0.85}
        angle={-26}
      />
      <Shockwave
        name="音爆光环 · 亮相"
        from={ARRIVE}
        durationInFrames={24}
        radius={470}
        color="#ff70bc"
        thickness={52}
        intensity={0.85}
      />
      <Burst
        name="浪漫星心迸发"
        from={ARRIVE}
        durationInFrames={54}
        count={68}
        kind="heart"
        colors={["#ff4f9e", "#ff94cc", "#ffd3e8", "#74e7ff"]}
        size={22}
        speed={26}
        shell={0.45}
        gravity={0.14}
        drag={0.065}
        life={46}
        sway={12}
        seed={17}
      />
      <Burst
        name="礼花碎星 · 亮相"
        from={ARRIVE}
        durationInFrames={46}
        count={56}
        kind="spark"
        colors={["#ffffff", "#ffe28a", "#78ebff"]}
        size={8}
        speed={30}
        shell={0.62}
        gravity={0.08}
        drag={0.08}
        life={36}
        seed={33}
      />
      <SpeedLines
        name="高空速度线 · 掠出"
        from={EXIT_AT - 2}
        durationInFrames={26}
        angle={-28}
        count={36}
        color="#9deeff"
        length={420}
        thickness={3.5}
        speed={78}
        intensity={0.65}
        seed={29}
      />
      <GiftArt
        name="浪漫专机"
        from={0}
        durationInFrames={TOTAL}
        gift="airplane"
        size={SIZE}
        bloom={0.58}
        float={7}
        sway={1.8}
        shineAt={36}
        shineFrames={20}
        style={{
          opacity,
          translate: `${(pose.x - CX).toFixed(2)}px ${(pose.y - CY).toFixed(2)}px`,
          rotate: `${((pose.angle - ART_ANGLE) / DEG).toFixed(2)}deg`,
          scale: pose.scale,
        }}
      />
      <OrbitRing
        name="玫瑰金航道环 · 前"
        from={ARRIVE}
        durationInFrames={72}
        radius={268}
        tilt={0.28}
        roll={-16}
        color="#ff77b7"
        core="#ffffff"
        arcs={2}
        speed={7.5}
        side="front"
      />
      <Drift
        name="飘落 · 玫瑰花瓣雨"
        from={18}
        durationInFrames={92}
        kind="petal"
        colors={["#ff4d94", "#ff8fc2", "#ffd6e8"]}
        count={32}
        size={26}
        speed={6.5}
        wind={1.4}
        sway={28}
        fromY={-60}
        toY={1260}
        seed={42}
        fadeIn={10}
        fadeOut={16}
      />
      <Sparkles
        name="高空星芒"
        from={ARRIVE - 2}
        durationInFrames={88}
        spreadX={340}
        spreadY={360}
        hollow={0.35}
        count={48}
        colors={["#ffffff", "#ffd6eb", "#a4efff"]}
        size={22}
        seed={9}
      />
    </Stage>
  );
};
