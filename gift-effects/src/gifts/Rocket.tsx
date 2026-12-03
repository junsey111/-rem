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
  Trail,
  Vignette,
  type PathFn,
} from "../fx";
import { clamp, DEG, easeInOutSine, easeOutBack, lerp } from "../lib/math";
import { bezier2, bezier2Angle } from "../lib/path";
import { CX, CY } from "../stage";

/*
 * 爱心火箭：从左下角高速切入 → 急刹悬停 → 蓄力后向右上角冲出屏幕。
 *
 * 火箭的飞行轨迹是程序化的（尾焰和彗尾要跟着同一条轨迹走），
 * 调整下面这几个常量即可改变节奏；其余图层都可以在 Studio 面板里直接调。
 */

const SIZE = 360;
/** 礼物图里机头的朝向：右上 45° */
const ART_ANGLE = -45 * DEG;
/** 喷口（图里自带那截蓝色火焰的末端）到礼物中心的距离 */
const NOZZLE = SIZE * 0.36;

const ENTER_AT = 5;
const ENTER_FRAMES = 27;
/** 火箭第一次冲到舞台中心的帧，入场冲击波对齐到这里 */
const ARRIVE = 18;
const WINDUP_AT = 88;
const LAUNCH_AT = 96;
const LAUNCH_FRAMES = 18;

const HOME = { x: CX, y: CY };
const ENTER_FROM = { x: -200, y: 1370 };
const ENTER_VIA = { x: CX - 190, y: CY + 190 };
const PULL_BACK = 40;
const LAUNCH_FROM = {
  x: CX - Math.cos(ART_ANGLE) * PULL_BACK,
  y: CY - Math.sin(ART_ANGLE) * PULL_BACK,
};
const LAUNCH_VIA = {
  x: CX + Math.cos(ART_ANGLE) * 240,
  y: CY + Math.sin(ART_ANGLE) * 240,
};
const LAUNCH_TO = { x: 820, y: -360 };

const rocketPose = (frame: number) => {
  if (frame < WINDUP_AT) {
    // 入场：带回弹的缓出，冲过中心一点再收回来，像急刹
    const t = easeOutBack((frame - ENTER_AT) / ENTER_FRAMES, 1.15);
    const p = bezier2(ENTER_FROM, ENTER_VIA, HOME, t);
    return {
      x: p.x,
      y: p.y,
      angle: bezier2Angle(ENTER_FROM, ENTER_VIA, HOME, t),
      scale: lerp(0.5, 1, t),
    };
  }
  if (frame < LAUNCH_AT) {
    // 蓄力：向后一沉
    const k = easeInOutSine((frame - WINDUP_AT) / (LAUNCH_AT - WINDUP_AT));
    return {
      x: lerp(HOME.x, LAUNCH_FROM.x, k),
      y: lerp(HOME.y, LAUNCH_FROM.y, k),
      angle: ART_ANGLE,
      scale: lerp(1, 0.93, k),
    };
  }
  // 冲刺：起步慢，随后急剧加速飞出屏幕
  const t = Math.pow(clamp((frame - LAUNCH_AT) / LAUNCH_FRAMES), 2.6);
  const p = bezier2(LAUNCH_FROM, LAUNCH_VIA, LAUNCH_TO, t);
  return {
    x: p.x,
    y: p.y,
    angle: bezier2Angle(LAUNCH_FROM, LAUNCH_VIA, LAUNCH_TO, t),
    scale: lerp(0.93, 0.72, t),
  };
};

/** 喷口位置：尾焰、彗尾都从这里发出 */
const rocketNozzle: PathFn = (frame) => {
  const pose = rocketPose(frame);
  const d = NOZZLE * pose.scale;
  return {
    x: pose.x - Math.cos(pose.angle) * d,
    y: pose.y - Math.sin(pose.angle) * d,
    angle: pose.angle,
  };
};

const NOZZLE_HOME = rocketNozzle(60);

export const Rocket: React.FC = () => {
  const frame = useCurrentFrame();
  const pose = rocketPose(frame);

  return (
    <Stage>
      <Vignette
        name="暗角"
        from={0}
        durationInFrames={120}
        color="#040a26"
        strength={0.55}
      />
      <SpeedLines
        name="速度线 · 入场"
        from={0}
        durationInFrames={28}
        angle={128}
        count={22}
        color="#8fdcff"
        length={340}
        thickness={2.5}
        speed={62}
        intensity={0.4}
        seed={11}
      />
      <Glow
        name="舞台蓝光"
        from={14}
        durationInFrames={92}
        radius={400}
        color="#2f7bff"
        core="#bfe6ff"
        intensity={0.55}
      />
      <LightRays
        name="放射光束"
        from={16}
        durationInFrames={88}
        radius={660}
        color="#49c8ff"
        accent="#ffffff"
        rays={18}
        speed={9}
        intensity={0.5}
        seed={4}
      />
      <Sparkles
        name="远景光斑"
        from={ARRIVE}
        durationInFrames={86}
        spreadX={330}
        spreadY={420}
        hollow={0.25}
        count={18}
        kind="glow"
        colors={["#4fd8ff", "#7aa8ff", "#ff9ccb"]}
        size={54}
        blur={5}
        seed={41}
      />
      <SpeedLines
        name="速度线 · 冲刺"
        from={92}
        durationInFrames={28}
        angle={118}
        count={44}
        color="#a8e4ff"
        length={420}
        thickness={4}
        speed={84}
        intensity={0.7}
        seed={23}
      />
      <OrbitRing
        name="能量环 · 后"
        from={ARRIVE + 2}
        durationInFrames={78}
        radius={262}
        tilt={0.3}
        roll={-18}
        color="#4fd8ff"
        arcs={2}
        speed={8}
        side="back"
      />
      <Ribbon
        name="彗尾光带"
        from={0}
        durationInFrames={120}
        path={rocketNozzle}
        length={9}
        thickness={74}
        color="#2fb6ff"
        core="#f2fbff"
        offset={-8}
        kick={12}
        intensity={0.95}
        blur={5}
        fadeIn={2}
        fadeOut={4}
      />
      <Trail
        name="尾焰 · 火星"
        from={0}
        durationInFrames={120}
        path={rocketNozzle}
        start={ENTER_AT}
        end={114}
        rate={2.2}
        kind="spark"
        colors={["#ffffff", "#9fe8ff", "#6fd4ff", "#ff8ac4"]}
        size={6}
        life={24}
        offset={10}
        jitter={30}
        kick={17}
        drag={0.06}
        gravity={0.1}
        grow={0.5}
        seed={19}
      />
      <Flash
        name="闪光 · 抵达"
        from={ARRIVE - 1}
        durationInFrames={14}
        radius={580}
        color="#bfe9ff"
        intensity={0.8}
      />
      <Shockwave
        name="冲击波 · 抵达"
        from={ARRIVE}
        durationInFrames={24}
        radius={480}
        color="#55ccff"
        thickness={54}
        intensity={0.85}
      />
      <Burst
        name="火花 · 抵达"
        from={ARRIVE}
        durationInFrames={50}
        count={70}
        kind="spark"
        colors={["#ffffff", "#8fe7ff", "#4fd8ff", "#ff8ac4"]}
        size={9}
        speed={32}
        shell={0.55}
        gravity={0.1}
        drag={0.09}
        life={36}
        seed={5}
      />
      <Flash
        name="闪光 · 冲刺"
        from={LAUNCH_AT}
        durationInFrames={14}
        x={NOZZLE_HOME.x}
        y={NOZZLE_HOME.y}
        radius={540}
        color="#bfe9ff"
        intensity={0.9}
      />
      <Shockwave
        name="冲击波 · 冲刺"
        from={LAUNCH_AT + 1}
        durationInFrames={22}
        x={NOZZLE_HOME.x}
        y={NOZZLE_HOME.y}
        radius={540}
        color="#6fd4ff"
        thickness={60}
        intensity={0.9}
      />
      <GiftArt
        name="火箭"
        from={0}
        durationInFrames={120}
        gift="rocket"
        size={SIZE}
        bloom={0.6}
        float={6}
        sway={1.2}
        shineAt={40}
        shineFrames={18}
        style={{
          translate: `${(pose.x - CX).toFixed(2)}px ${(pose.y - CY).toFixed(2)}px`,
          rotate: `${((pose.angle - ART_ANGLE) / DEG).toFixed(2)}deg`,
          scale: pose.scale,
        }}
      />
      <OrbitRing
        name="能量环 · 前"
        from={ARRIVE + 2}
        durationInFrames={78}
        radius={262}
        tilt={0.3}
        roll={-18}
        color="#4fd8ff"
        arcs={2}
        speed={8}
        side="front"
      />
      <Drift
        name="爱心 · 上升"
        from={22}
        durationInFrames={78}
        kind="heart"
        colors={["#ff5fa2", "#ff8ac4", "#ffc2dd"]}
        count={16}
        size={34}
        speed={5.5}
        sway={30}
        xMin={90}
        xMax={630}
        fromY={920}
        toY={150}
        seed={31}
        fadeIn={12}
        fadeOut={16}
      />
      <Sparkles
        name="星光"
        from={ARRIVE}
        durationInFrames={84}
        spreadX={320}
        spreadY={350}
        hollow={0.42}
        count={50}
        colors={["#ffffff", "#bfeaff", "#ffd6ea"]}
        size={24}
        seed={3}
      />
    </Stage>
  );
};
