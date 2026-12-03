import type { Gift } from '@/types/platform';

/** 主礼物舞台纵向中心比例（置于主播信息栏下方、舞台铭牌与横幅之上，避免任何文字遮挡）。 */
export const STAGE_CENTER_Y_FRAC = 0.305;

/** 各礼物专属抖音风全屏动效编排枚举（1:1 对齐 Android QumiGiftEffects.kt）。 */
export type GiftChoreography =
  | 'ROCKET_LAUNCH'
  | 'LOVE_JET'
  | 'DREAM_CASTLE'
  | 'ROYAL_CROWN'
  | 'OCEAN_HEART'
  | 'GOLDEN_LION_ROAR'
  | 'GALA_FIREWORKS'
  | 'BATTLE_DRUM_BEAT'
  | 'DIAMOND_PROPOSAL'
  | 'BIRTHDAY_PARTY'
  | 'PEACH_BLOSSOM_WHIRL'
  | 'ROSE_PETAL_STORM'
  | 'PANDA_BOUNCE'
  | 'HEART_BUBBLE_POP'
  | 'PERFUME_MIST'
  | 'AROMA_COFFEE'
  | 'SWEET_DONUT'
  | 'RAINBOW_CLOUD'
  | 'CYBER_GG_NEON';

/** 全屏粒子几何外观枚举。 */
export type GiftParticleKind =
  | 'STAR'
  | 'HEART'
  | 'CONFETTI'
  | 'ORB'
  | 'ROSE_PETAL'
  | 'BLOSSOM'
  | 'BAMBOO_LEAF'
  | 'SPRINKLE'
  | 'BUBBLE'
  | 'DIAMOND_SHARD'
  | 'SPARK_STREAK';

/** 单份礼物完整视觉主题方案。 */
export interface GiftThemeSpec {
  choreography: GiftChoreography;
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  badgeLabel: string;
  durationMs: number;
  particleCount: number;
  particleKinds: GiftParticleKind[];
  artworkSizeDp: number;
}

/** 中心礼物主视觉在当前编排下的逐帧位姿参数。 */
export interface StageArtworkPose {
  offsetXWidthRatio: number;
  offsetYDp: number;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  alpha: number;
  showPedestal: boolean;
}

/** 高爆发礼物全屏微震动反馈偏移。 */
export interface ScreenShakeOffset {
  xPx: number;
  yPx: number;
}

/** 单颗全屏粒子运动与渲染配置。 */
export interface GiftParticleSpec {
  startXFrac: number;
  startYFrac: number;
  angleRad: number;
  speedFactor: number;
  gravityFactor: number;
  swayFreq: number;
  swayAmp: number;
  sizeDp: number;
  spinSpeed: number;
  delayFraction: number;
  color: string;
  kind: GiftParticleKind;
  isRainMode: boolean;
  isSpiralMode: boolean;
}

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 将 #RRGGBB 十六进制颜色转换为带透明度的 rgba() 字符串。 */
export function hexRgba(hex: string, alpha: number): string {
  const a = clamp01(alpha);
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return `rgba(255, 255, 255, ${a.toFixed(3)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/** 字符串哈希（与 Kotlin String.hashCode() 一致，确保同礼物同 nonce 粒子分布一致）。 */
export function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (Math.imul(31, h) + input.charCodeAt(i)) | 0;
  }
  return h;
}

/** 轻量可复现伪随机数生成器（Mulberry32）。 */
function createRng(seed: number): () => number {
  let state = (seed | 0) ^ 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 各类礼物专属视觉配置表（统一维护，避免重复分支构造）。 */
const THEME_CONFIG_TABLE: Record<GiftChoreography, Omit<GiftThemeSpec, 'choreography'>> = {
  ROCKET_LAUNCH: {
    primary: '#FF5722',
    secondary: '#00E5FF',
    accent: '#FFD740',
    glow: '#FF1744',
    badgeLabel: '✦ 超级火箭 · 撕裂长空 ✦',
    durationMs: 3700,
    particleCount: 96,
    particleKinds: ['SPARK_STREAK', 'STAR', 'HEART', 'ORB'],
    artworkSizeDp: 190,
  },
  LOVE_JET: {
    primary: '#FF2E93',
    secondary: '#40E0FF',
    accent: '#FFE082',
    glow: '#FF6EC7',
    badgeLabel: '✦ 浪漫专机 · 全屏告白 ✦',
    durationMs: 3600,
    particleCount: 86,
    particleKinds: ['HEART', 'ROSE_PETAL', 'STAR', 'CONFETTI'],
    artworkSizeDp: 186,
  },
  DREAM_CASTLE: {
    primary: '#FFD740',
    secondary: '#B388FF',
    accent: '#64FFDA',
    glow: '#FF4081',
    badgeLabel: '✦ 梦幻城堡 · 极光降临 ✦',
    durationMs: 3900,
    particleCount: 116,
    particleKinds: ['DIAMOND_SHARD', 'STAR', 'SPARK_STREAK', 'ORB'],
    artworkSizeDp: 190,
  },
  ROYAL_CROWN: {
    primary: '#FFD700',
    secondary: '#FF8F00',
    accent: '#FFFFFF',
    glow: '#FF1744',
    badgeLabel: '✦ 至尊皇冠 · 黄金加冕 ✦',
    durationMs: 3750,
    particleCount: 110,
    particleKinds: ['DIAMOND_SHARD', 'STAR', 'SPARK_STREAK'],
    artworkSizeDp: 186,
  },
  OCEAN_HEART: {
    primary: '#00E5FF',
    secondary: '#2979FF',
    accent: '#E0F7FA',
    glow: '#1DE9B6',
    badgeLabel: '✦ 海洋之心 · 深海幻境 ✦',
    durationMs: 3900,
    particleCount: 116,
    particleKinds: ['BUBBLE', 'DIAMOND_SHARD', 'STAR', 'ORB'],
    artworkSizeDp: 188,
  },
  GOLDEN_LION_ROAR: {
    primary: '#FFC400',
    secondary: '#FF3D00',
    accent: '#FFEA00',
    glow: '#D50000',
    badgeLabel: '✦ 黄金雄狮 · 霸气咆哮 ✦',
    durationMs: 3700,
    particleCount: 112,
    particleKinds: ['SPARK_STREAK', 'STAR', 'ORB'],
    artworkSizeDp: 184,
  },
  GALA_FIREWORKS: {
    primary: '#FFD740',
    secondary: '#FF4081',
    accent: '#00E5FF',
    glow: '#E040FB',
    badgeLabel: '✦ 星光烟火 · 盛世绽放 ✦',
    durationMs: 3700,
    particleCount: 114,
    particleKinds: ['SPARK_STREAK', 'STAR', 'CONFETTI', 'ORB'],
    artworkSizeDp: 176,
  },
  BATTLE_DRUM_BEAT: {
    primary: '#FF1744',
    secondary: '#FFD740',
    accent: '#00E5FF',
    glow: '#D500F9',
    badgeLabel: '✦ 战鼓雷鸣 · 全场震颤 ✦',
    durationMs: 3450,
    particleCount: 96,
    particleKinds: ['SPARK_STREAK', 'STAR', 'CONFETTI'],
    artworkSizeDp: 180,
  },
  DIAMOND_PROPOSAL: {
    primary: '#FF80AB',
    secondary: '#80D8FF',
    accent: '#FFE57F',
    glow: '#EA80FC',
    badgeLabel: '✦ 璀璨钻戒 · 永恒闪耀 ✦',
    durationMs: 3650,
    particleCount: 108,
    particleKinds: ['DIAMOND_SHARD', 'HEART', 'STAR'],
    artworkSizeDp: 184,
  },
  BIRTHDAY_PARTY: {
    primary: '#FF4081',
    secondary: '#FFEA00',
    accent: '#00E676',
    glow: '#40C4FF',
    badgeLabel: '✦ 生日派对 · 礼炮狂欢 ✦',
    durationMs: 3550,
    particleCount: 96,
    particleKinds: ['CONFETTI', 'STAR', 'ORB'],
    artworkSizeDp: 192,
  },
  PEACH_BLOSSOM_WHIRL: {
    primary: '#FF80AB',
    secondary: '#FF6E40',
    accent: '#FFD740',
    glow: '#FF4081',
    badgeLabel: '✦ 十里桃花 · 好运旋风 ✦',
    durationMs: 3450,
    particleCount: 90,
    particleKinds: ['BLOSSOM', 'ROSE_PETAL', 'STAR'],
    artworkSizeDp: 188,
  },
  ROSE_PETAL_STORM: {
    primary: '#FF1744',
    secondary: '#FF5288',
    accent: '#FFE082',
    glow: '#D50057',
    badgeLabel: '✦ 浪漫玫瑰 · 花瓣雨落 ✦',
    durationMs: 3000,
    particleCount: 74,
    particleKinds: ['ROSE_PETAL', 'HEART', 'ORB'],
    artworkSizeDp: 152,
  },
  PANDA_BOUNCE: {
    primary: '#00E676',
    secondary: '#FF69B4',
    accent: '#FFE57F',
    glow: '#69F0AE',
    badgeLabel: '✦ 爱心熊猫 · 萌力暴击 ✦',
    durationMs: 3050,
    particleCount: 76,
    particleKinds: ['BAMBOO_LEAF', 'HEART', 'STAR'],
    artworkSizeDp: 158,
  },
  HEART_BUBBLE_POP: {
    primary: '#FF2E8B',
    secondary: '#E040FB',
    accent: '#64FFDA',
    glow: '#FF80AB',
    badgeLabel: '✦ 心动泡泡 · 梦幻漫溢 ✦',
    durationMs: 3000,
    particleCount: 78,
    particleKinds: ['BUBBLE', 'HEART', 'STAR'],
    artworkSizeDp: 154,
  },
  PERFUME_MIST: {
    primary: '#CE93D8',
    secondary: '#FFAB91',
    accent: '#FFF59D',
    glow: '#EA80FC',
    badgeLabel: '✦ 梦幻香水 · 星雾萦绕 ✦',
    durationMs: 3150,
    particleCount: 76,
    particleKinds: ['ORB', 'DIAMOND_SHARD', 'STAR'],
    artworkSizeDp: 166,
  },
  AROMA_COFFEE: {
    primary: '#FFB300',
    secondary: '#FF7043',
    accent: '#FFF3E0',
    glow: '#FF8A80',
    badgeLabel: '✦ 醇香咖啡 · 暖心拉花 ✦',
    durationMs: 2900,
    particleCount: 66,
    particleKinds: ['HEART', 'ORB', 'STAR'],
    artworkSizeDp: 154,
  },
  SWEET_DONUT: {
    primary: '#FF4081',
    secondary: '#00E5FF',
    accent: '#FFEA00',
    glow: '#AA00FF',
    badgeLabel: '✦ 甜蜜糖霜 · 彩虹旋风 ✦',
    durationMs: 2950,
    particleCount: 78,
    particleKinds: ['SPRINKLE', 'CONFETTI', 'STAR'],
    artworkSizeDp: 154,
  },
  RAINBOW_CLOUD: {
    primary: '#40C4FF',
    secondary: '#FF80AB',
    accent: '#FFD740',
    glow: '#B388FF',
    badgeLabel: '✦ 七彩祥云 · 星雨奇缘 ✦',
    durationMs: 3050,
    particleCount: 74,
    particleKinds: ['STAR', 'BUBBLE', 'ORB'],
    artworkSizeDp: 160,
  },
  CYBER_GG_NEON: {
    primary: '#00F5D4',
    secondary: '#FF007F',
    accent: '#FFEE32',
    glow: '#9D4EDD',
    badgeLabel: '✦ 高能霓虹 · 闪电暴击 ✦',
    durationMs: 2900,
    particleCount: 78,
    particleKinds: ['SPARK_STREAK', 'CONFETTI', 'STAR'],
    artworkSizeDp: 154,
  },
};

const CHOREOGRAPHY_MATCHERS: Array<{ choreo: GiftChoreography; keywords: string[] }> = [
  { choreo: 'ROCKET_LAUNCH', keywords: ['rocket', '火箭'] },
  { choreo: 'LOVE_JET', keywords: ['airplane', '告白', '飞机'] },
  { choreo: 'DREAM_CASTLE', keywords: ['castle', '城堡'] },
  { choreo: 'ROYAL_CROWN', keywords: ['crown', '皇冠'] },
  { choreo: 'OCEAN_HEART', keywords: ['gem', '海洋', '钻石'] },
  { choreo: 'GOLDEN_LION_ROAR', keywords: ['lion', '狮'] },
  { choreo: 'GALA_FIREWORKS', keywords: ['firework', '烟火', '烟花'] },
  { choreo: 'BATTLE_DRUM_BEAT', keywords: ['drum', '鼓'] },
  { choreo: 'DIAMOND_PROPOSAL', keywords: ['ring', '钻戒', '戒指'] },
  { choreo: 'BIRTHDAY_PARTY', keywords: ['cake', '生日', '派对'] },
  { choreo: 'PEACH_BLOSSOM_WHIRL', keywords: ['bouquet', '桃花', '花束'] },
  { choreo: 'PANDA_BOUNCE', keywords: ['panda', '熊猫'] },
  { choreo: 'PERFUME_MIST', keywords: ['perfume', '香水'] },
  { choreo: 'AROMA_COFFEE', keywords: ['coffee', '咖啡'] },
  { choreo: 'SWEET_DONUT', keywords: ['donut', '甜甜圈'] },
  { choreo: 'RAINBOW_CLOUD', keywords: ['cloud', '云'] },
  { choreo: 'ROSE_PETAL_STORM', keywords: ['rose', 'flower', '玫瑰', '鲜花'] },
  { choreo: 'HEART_BUBBLE_POP', keywords: ['heart', '爱心', '心动'] },
  { choreo: 'CYBER_GG_NEON', keywords: ['star', '星星'] },
];

/** 根据礼物 ID、名称与价格匹配专属抖音风全屏动效方案。 */
export function resolveGiftChoreography(gift: Gift): GiftThemeSpec {
  const id = (gift.id || '').trim().toLowerCase();
  const name = (gift.name || '').trim().toLowerCase();
  const key = `${id} ${name}`;
  const tokens = key.split(/[\s\-_]+/).filter(Boolean);

  let choreo: GiftChoreography | null = null;
  for (const rule of CHOREOGRAPHY_MATCHERS) {
    if (rule.keywords.some((kw) => id === kw || key.includes(kw))) {
      choreo = rule.choreo;
      break;
    }
  }
  if (!choreo) {
    if (id === 'gg' || tokens.includes('gg')) {
      choreo = 'CYBER_GG_NEON';
    } else if (gift.coinPrice >= 1000) {
      choreo = 'GALA_FIREWORKS';
    } else if (gift.category === 'heart') {
      choreo = 'PEACH_BLOSSOM_WHIRL';
    } else {
      choreo = 'CYBER_GG_NEON';
    }
  }

  const base = THEME_CONFIG_TABLE[choreo];
  const isHighNeon = choreo === 'CYBER_GG_NEON' && gift.coinPrice >= 1000;
  return {
    choreography: choreo,
    ...base,
    durationMs: isHighNeon ? 3400 : base.durationMs,
    artworkSizeDp: isHighNeon ? 182 : base.artworkSizeDp,
  };
}

/** 计算礼物震级档位（决定光环半径与入场弹性放大倍率）。 */
export function getChoreographyTier(theme: GiftThemeSpec, coinPrice: number): 1 | 2 | 3 {
  if (
    coinPrice >= 3000 ||
    theme.choreography === 'DREAM_CASTLE' ||
    theme.choreography === 'ROYAL_CROWN' ||
    theme.choreography === 'OCEAN_HEART' ||
    theme.choreography === 'GOLDEN_LION_ROAR'
  ) {
    return 3;
  }
  if (
    coinPrice >= 300 ||
    theme.choreography === 'ROCKET_LAUNCH' ||
    theme.choreography === 'LOVE_JET' ||
    theme.choreography === 'GALA_FIREWORKS' ||
    theme.choreography === 'BATTLE_DRUM_BEAT' ||
    theme.choreography === 'DIAMOND_PROPOSAL' ||
    theme.choreography === 'BIRTHDAY_PARTY' ||
    theme.choreography === 'PEACH_BLOSSOM_WHIRL'
  ) {
    return 2;
  }
  return 1;
}

const RAIN_CHOREOGRAPHIES = new Set<GiftChoreography>([
  'ROSE_PETAL_STORM',
  'HEART_BUBBLE_POP',
  'RAINBOW_CLOUD',
  'OCEAN_HEART',
  'ROYAL_CROWN',
]);

const SPIRAL_CHOREOGRAPHIES = new Set<GiftChoreography>([
  'PEACH_BLOSSOM_WHIRL',
  'SWEET_DONUT',
  'DIAMOND_PROPOSAL',
  'PERFUME_MIST',
]);

/** 生成主题粒子分布配置（支持飘落/上升气泡、螺旋旋风与中心爆裂三种轨迹）。 */
export function buildThemedGiftParticles(seed: number, theme: GiftThemeSpec): GiftParticleSpec[] {
  const rng = createRng(seed * 9973 + 17);
  const paletteColors = [theme.primary, theme.secondary, theme.accent, theme.glow, '#FFFFFF'];
  const isRainTheme = RAIN_CHOREOGRAPHIES.has(theme.choreography);
  const isSpiralTheme = SPIRAL_CHOREOGRAPHIES.has(theme.choreography);
  const list: GiftParticleSpec[] = [];

  for (let idx = 0; idx < theme.particleCount; idx++) {
    const kind = theme.particleKinds[idx % theme.particleKinds.length];
    const useRain = isRainTheme && idx % 4 !== 0;
    const useSpiral = isSpiralTheme && idx % 2 === 0;
    const wave2 = idx >= Math.floor((theme.particleCount * 2) / 3);
    const isRisingBubble =
      (theme.choreography === 'HEART_BUBBLE_POP' || theme.choreography === 'OCEAN_HEART') && useRain;

    let baseAngle: number;
    if (theme.choreography === 'ROCKET_LAUNCH') {
      baseAngle =
        idx % 2 === 0
          ? -Math.PI * 0.5 + (rng() - 0.5) * 1.1
          : (idx / theme.particleCount) * TAU;
    } else if (theme.choreography === 'BIRTHDAY_PARTY') {
      baseAngle =
        idx % 2 === 0
          ? -Math.PI * 0.34 + (rng() - 0.5) * 0.45
          : -Math.PI * 0.66 + (rng() - 0.5) * 0.45;
    } else if (wave2) {
      baseAngle = -Math.PI * 0.85 + rng() * Math.PI * 0.7;
    } else {
      baseAngle = (idx / ((theme.particleCount * 2) / 3)) * TAU + (rng() - 0.5) * 0.35;
    }

    const startX =
      theme.choreography === 'BIRTHDAY_PARTY' && !useRain
        ? idx % 2 === 0
          ? 0.06
          : 0.94
        : useRain
          ? 0.04 + rng() * 0.92
          : 0.5;

    const preSeed = idx % 2 === 0;
    let startY: number;
    if (theme.choreography === 'BIRTHDAY_PARTY') {
      startY = 0.88;
    } else if (isRisingBubble) {
      startY = preSeed ? 0.72 + rng() * 0.25 : 0.96;
    } else if (useRain) {
      startY = preSeed ? 0.02 + rng() * 0.58 : -0.02 - rng() * 0.22;
    } else {
      startY = STAGE_CENTER_Y_FRAC;
    }

    list.push({
      startXFrac: startX,
      startYFrac: startY,
      angleRad: baseAngle,
      speedFactor:
        theme.choreography === 'BIRTHDAY_PARTY'
          ? 0.9 + rng() * 0.9
          : wave2
            ? 0.62 + rng() * 0.86
            : 0.45 + rng() * 0.96,
      gravityFactor: useRain
        ? 0.35 + rng() * 0.35
        : wave2
          ? 0.4 + rng() * 0.42
          : 0.14 + rng() * 0.34,
      swayFreq: 2 + rng() * 4,
      swayAmp: 14 + rng() * 28,
      sizeDp: 10.5 + rng() * 14.5,
      spinSpeed: (rng() - 0.5) * 12,
      delayFraction:
        useRain && preSeed
          ? rng() * 0.08
          : useRain
            ? rng() * 0.22
            : wave2
              ? 0.1 + rng() * 0.14
              : rng() * 0.07,
      color: paletteColors[idx % paletteColors.length],
      kind,
      isRainMode: useRain,
      isSpiralMode: useSpiral,
    });
  }
  return list;
}

function drumBeatPulse(p: number): number {
  const beats = [0.14, 0.34, 0.54, 0.74];
  let best = 0;
  for (const b of beats) {
    const dt = p - b;
    if (dt >= 0 && dt <= 0.14) {
      const impulse = (1 - dt / 0.14) * (1 - dt / 0.14);
      if (impulse > best) best = impulse;
    }
  }
  return best;
}

function lionRoarIntensity(p: number): number {
  const r1 = p >= 0.16 && p <= 0.4 ? Math.sin(((p - 0.16) / 0.24) * Math.PI) : 0;
  const r2 = p >= 0.52 && p <= 0.76 ? Math.sin(((p - 0.52) / 0.24) * Math.PI) : 0;
  return Math.max(r1, r2 * 0.85);
}

/** 计算当前编排下中心礼物的逐帧动态位姿。 */
export function computeStageArtworkPose(
  theme: GiftThemeSpec,
  progress: number,
  timeSec: number,
  baseScale: number,
  masterAlpha: number,
): StageArtworkPose {
  const p = clamp01(progress);
  switch (theme.choreography) {
    case 'ROCKET_LAUNCH': {
      if (p < 0.25) {
        const charge = p / 0.25;
        return {
          offsetXWidthRatio: -0.04 + Math.sin(timeSec * 64) * 0.012 * charge,
          offsetYDp: 170 - charge * 16,
          scaleX: baseScale * (0.95 + 0.12 * charge),
          scaleY: baseScale * (0.95 + 0.12 * charge),
          rotationDeg: -14 + Math.sin(timeSec * 52) * 3,
          alpha: masterAlpha,
          showPedestal: false,
        };
      }
      if (p < 0.78) {
        const fly = clamp01((p - 0.25) / 0.53);
        const accel = fly * fly * (1.4 - 0.4 * fly);
        return {
          offsetXWidthRatio: -0.04 + accel * 0.16,
          offsetYDp: 154 - accel * 560,
          scaleX: baseScale * (1.06 - 0.18 * fly),
          scaleY: baseScale * (1.14 - 0.16 * fly),
          rotationDeg: -10 + accel * 6,
          alpha: clamp01(masterAlpha * (1 - clamp01((fly - 0.8) / 0.2))),
          showPedestal: false,
        };
      }
      return {
        offsetXWidthRatio: 0,
        offsetYDp: 0,
        scaleX: 1,
        scaleY: 1,
        rotationDeg: 0,
        alpha: 0,
        showPedestal: false,
      };
    }
    case 'LOVE_JET': {
      const flyAlpha = clamp01(masterAlpha * (1 - clamp01((p - 0.86) / 0.14)));
      const xRatio =
        p < 0.35
          ? -0.44 + (p / 0.35) * 0.44
          : p < 0.58
            ? ((p - 0.35) / 0.23) * 0.06
            : 0.06 + ((p - 0.58) / 0.42) * 0.48;
      const yDp =
        p < 0.35
          ? 195 - (p / 0.35) * 235
          : p < 0.58
            ? -40 + Math.sin(((p - 0.35) / 0.23) * Math.PI) * 14
            : -40 - ((p - 0.58) / 0.42) * 320;
      const bankDeg =
        p < 0.35
          ? -24 + (p / 0.35) * 16
          : p < 0.58
            ? -8 + Math.sin(timeSec * 7) * 5
            : -8 - ((p - 0.58) / 0.42) * 18;
      const zoom = 1.05 + 0.12 * Math.sin(p * Math.PI);
      return {
        offsetXWidthRatio: xRatio,
        offsetYDp: yDp,
        scaleX: baseScale * zoom,
        scaleY: baseScale * zoom,
        rotationDeg: bankDeg,
        alpha: flyAlpha,
        showPedestal: false,
      };
    }
    case 'ROYAL_CROWN': {
      const drop = clamp01(p / 0.26);
      const eased = 1 - Math.pow(1 - drop, 3);
      return {
        offsetXWidthRatio: 0,
        offsetYDp: -230 * (1 - eased) + Math.sin(timeSec * 3.4) * 6,
        scaleX: baseScale * (0.68 + 0.36 * eased),
        scaleY: baseScale * (0.68 + 0.36 * eased),
        rotationDeg: Math.sin(timeSec * 2.2) * 3.5,
        alpha: masterAlpha,
        showPedestal: eased > 0.72,
      };
    }
    case 'BATTLE_DRUM_BEAT': {
      const pulse = drumBeatPulse(p);
      return {
        offsetXWidthRatio: 0,
        offsetYDp: Math.sin(timeSec * 3.5) * 4 - pulse * 10,
        scaleX: baseScale * (1 + pulse * 0.25),
        scaleY: baseScale * (1 + pulse * 0.21),
        rotationDeg: Math.sin(timeSec * 12) * 4 * pulse,
        alpha: masterAlpha,
        showPedestal: true,
      };
    }
    case 'PANDA_BOUNCE': {
      const hops = Math.abs(Math.sin(p * 3.5 * Math.PI));
      const squash = 1 - hops * 0.14;
      return {
        offsetXWidthRatio: 0,
        offsetYDp: 12 - hops * 54,
        scaleX: baseScale * (hops < 0.2 ? 1.16 : 0.94 + (1 - squash) * 0.4),
        scaleY: baseScale * (hops < 0.2 ? 0.84 : 1.06),
        rotationDeg: Math.sin(p * 3.5 * Math.PI) * 9,
        alpha: masterAlpha,
        showPedestal: true,
      };
    }
    case 'SWEET_DONUT': {
      const spinPhase = clamp01(p / 0.42);
      const pulse = 1 + 0.08 * Math.sin(p * 3 * Math.PI);
      return {
        offsetXWidthRatio: 0,
        offsetYDp: Math.sin(timeSec * 4.8) * 8,
        scaleX: baseScale * pulse,
        scaleY: baseScale * pulse,
        rotationDeg: 360 * (1 - Math.pow(1 - spinPhase, 2)) + Math.sin(timeSec * 4) * 8,
        alpha: masterAlpha,
        showPedestal: true,
      };
    }
    case 'GOLDEN_LION_ROAR': {
      const roar = lionRoarIntensity(p);
      return {
        offsetXWidthRatio: 0,
        offsetYDp: Math.sin(timeSec * 3.2) * 5 - roar * 16,
        scaleX: baseScale * (1 + roar * 0.24),
        scaleY: baseScale * (1 + roar * 0.24),
        rotationDeg: Math.sin(timeSec * 28) * 4 * roar,
        alpha: masterAlpha,
        showPedestal: true,
      };
    }
    case 'GALA_FIREWORKS':
    case 'ROSE_PETAL_STORM':
    case 'HEART_BUBBLE_POP':
    case 'OCEAN_HEART':
    case 'RAINBOW_CLOUD':
    case 'PEACH_BLOSSOM_WHIRL':
    case 'PERFUME_MIST': {
      const sway = Math.sin(timeSec * 3.2);
      const zoom = 1 + 0.05 * Math.sin(timeSec * 4.5);
      return {
        offsetXWidthRatio: theme.choreography === 'RAINBOW_CLOUD' ? sway * 0.02 : 0,
        offsetYDp: sway * 9,
        scaleX: baseScale * zoom,
        scaleY: baseScale * zoom,
        rotationDeg: Math.sin(timeSec * 2.4) * 5.5,
        alpha: masterAlpha,
        showPedestal: false,
      };
    }
    default:
      return {
        offsetXWidthRatio: 0,
        offsetYDp: Math.sin(timeSec * 3.8) * 7,
        scaleX: baseScale,
        scaleY: baseScale,
        rotationDeg: Math.sin(timeSec * 2.6) * 4.5,
        alpha: masterAlpha,
        showPedestal: true,
      };
  }
}

/** 计算全屏震动反馈偏移。 */
export function computeScreenShake(
  theme: GiftThemeSpec,
  progress: number,
  timeSec: number,
): ScreenShakeOffset {
  let intensity = 0;
  if (theme.choreography === 'ROCKET_LAUNCH') {
    if (progress < 0.25) intensity = (progress / 0.25) * 6.5;
    else if (progress >= 0.74 && progress <= 0.9) intensity = (1 - (progress - 0.74) / 0.16) * 8;
    else intensity = 1.5;
  } else if (theme.choreography === 'GOLDEN_LION_ROAR') {
    intensity = lionRoarIntensity(progress) * 9;
  } else if (theme.choreography === 'BATTLE_DRUM_BEAT') {
    intensity = drumBeatPulse(progress) * 7.5;
  } else if (theme.choreography === 'CYBER_GG_NEON' && progress < 0.35) {
    intensity = (1 - progress / 0.35) * 5.5;
  }
  if (intensity <= 0.1) return { xPx: 0, yPx: 0 };
  return {
    xPx: Math.sin(timeSec * 72) * intensity,
    yPx: Math.cos(timeSec * 61) * intensity * 0.8,
  };
}

/** 绘制全屏舞台聚光压底、四边霓虹呼吸光框与分礼物专属大型背景幕布。 */
export function drawGiftSpecialBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  t: number,
  masterAlpha: number,
): void {
  const maxDim = Math.max(w, h);
  const minDim = Math.min(w, h);
  const focusY = h * STAGE_CENTER_Y_FRAC;

  // 1. 抖音风聚光暗角压底，突出前景霓虹光环与粒子群
  const vignette = ctx.createRadialGradient(w * 0.5, focusY, 0, w * 0.5, focusY, maxDim * 0.72);
  vignette.addColorStop(0, `rgba(11, 4, 27, ${(0.34 * masterAlpha).toFixed(3)})`);
  vignette.addColorStop(1, `rgba(4, 1, 13, ${(0.54 * masterAlpha).toFixed(3)})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // 2. 四边霓虹呼吸氛围光框
  const edgeW = minDim * 0.1;
  const edgePulse = (0.58 + 0.42 * Math.sin(t * 6.5)) * masterAlpha;

  const topG = ctx.createLinearGradient(0, 0, 0, h * 0.28);
  topG.addColorStop(0, hexRgba(theme.primary, 0.36 * edgePulse));
  topG.addColorStop(1, 'transparent');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, h * 0.28);

  const botG = ctx.createLinearGradient(0, h * 0.7, 0, h);
  botG.addColorStop(0, 'transparent');
  botG.addColorStop(1, hexRgba(theme.secondary, 0.34 * edgePulse));
  ctx.fillStyle = botG;
  ctx.fillRect(0, h * 0.7, w, h * 0.3);

  const leftG = ctx.createLinearGradient(0, 0, edgeW * 1.6, 0);
  leftG.addColorStop(0, hexRgba(theme.accent, 0.28 * edgePulse));
  leftG.addColorStop(1, 'transparent');
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, edgeW * 1.6, h);

  const rightG = ctx.createLinearGradient(w - edgeW * 1.6, 0, w, 0);
  rightG.addColorStop(0, 'transparent');
  rightG.addColorStop(1, hexRgba(theme.glow, 0.28 * edgePulse));
  ctx.fillStyle = rightG;
  ctx.fillRect(w - edgeW * 1.6, 0, edgeW * 1.6, h);

  // 3. 分礼物专属大型环境幕布
  switch (theme.choreography) {
    case 'DREAM_CASTLE':
      drawAuroraCurtains(ctx, w, h, theme, t, masterAlpha);
      drawStageSearchlights(ctx, w, h, theme.accent, theme.primary, t, masterAlpha, 6);
      break;
    case 'ROYAL_CROWN':
      drawStageSearchlights(ctx, w, h, theme.primary, '#FFFFFF', t, masterAlpha, 4);
      drawGoldenLiquidRain(ctx, w, h, theme.primary, t, masterAlpha);
      break;
    case 'OCEAN_HEART':
      drawOceanCausticBeams(ctx, w, h, theme, t, masterAlpha);
      break;
    case 'RAINBOW_CLOUD':
      drawRainbowArch(ctx, w, h, t, masterAlpha);
      break;
    case 'LOVE_JET':
    case 'BIRTHDAY_PARTY':
      drawStageSearchlights(ctx, w, h, theme.secondary, theme.primary, t, masterAlpha, 4);
      break;
    case 'GALA_FIREWORKS':
      drawStageSearchlights(ctx, w, h, theme.glow, theme.accent, t, masterAlpha, 2);
      break;
    case 'PEACH_BLOSSOM_WHIRL':
    case 'ROSE_PETAL_STORM':
      drawPeachVortexRibbons(ctx, w, h, theme, t, masterAlpha);
      break;
    default:
      break;
  }
}

/** 分礼物定制舞台中央背光与几何阵纹（彻底摆脱千篇一律双圆环）。 */
export function drawGiftStageAura(
  ctx: CanvasRenderingContext2D,
  w: number,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  maxRadius: number,
  pose: StageArtworkPose,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  const glowPulse = 0.9 + 0.1 * Math.sin(t * 4.5);
  const auraCx = stageCx + pose.offsetXWidthRatio * w;
  const auraCy = stageCy + pose.offsetYDp;
  const isFlight =
    theme.choreography === 'ROCKET_LAUNCH' || theme.choreography === 'LOVE_JET';
  const focusX = isFlight ? auraCx : stageCx;
  const focusY = isFlight ? auraCy : stageCy;

  const glowR = maxRadius * 1.15 * glowPulse;
  const auraGrad = ctx.createRadialGradient(focusX, focusY, 0, focusX, focusY, glowR);
  auraGrad.addColorStop(0, hexRgba(theme.primary, 0.44 * masterAlpha * Math.max(0.25, pose.alpha)));
  auraGrad.addColorStop(0.45, hexRgba(theme.glow, 0.24 * masterAlpha));
  auraGrad.addColorStop(0.75, hexRgba(theme.secondary, 0.1 * masterAlpha));
  auraGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(focusX, focusY, glowR, 0, TAU);
  ctx.fill();

  switch (theme.choreography) {
    case 'ROSE_PETAL_STORM':
    case 'PEACH_BLOSSOM_WHIRL': {
      const petalCount = theme.choreography === 'PEACH_BLOSSOM_WHIRL' ? 5 : 8;
      ctx.save();
      ctx.translate(stageCx, stageCy);
      ctx.rotate((t * 22 * Math.PI) / 180);
      for (let i = 0; i < petalCount; i++) {
        ctx.save();
        ctx.rotate((i * TAU) / petalCount);
        const rx = 62;
        const ry = 138 * glowPulse;
        const petalG = ctx.createLinearGradient(0, -ry, 0, ry * 0.35);
        petalG.addColorStop(0, hexRgba(theme.primary, 0.34 * masterAlpha));
        petalG.addColorStop(1, 'transparent');
        ctx.fillStyle = petalG;
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.32, rx, ry * 0.68, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      break;
    }
    case 'GALA_FIREWORKS': {
      const flash = (1 - clamp01(p * 3.5)) * masterAlpha;
      if (flash > 0.02) {
        fillCircle(ctx, stageCx, stageCy, maxRadius * 0.72, `rgba(255,255,255,${(flash * 0.7).toFixed(3)})`);
      }
      break;
    }
    case 'GOLDEN_LION_ROAR': {
      const roar = lionRoarIntensity(p);
      drawRadialSpokedRays(ctx, stageCx, stageCy, maxRadius * (1.05 + roar * 0.25), theme.primary, theme.secondary, 14, t * 32, 0.36 * masterAlpha);
      for (let r = 0; r < 2; r++) {
        const ringR = 88 + r * 36 + roar * 26;
        strokeCircle(ctx, stageCx, stageCy, ringR, hexRgba(theme.primary, (0.75 - r * 0.2) * masterAlpha), 3.8 - r);
      }
      break;
    }
    case 'BATTLE_DRUM_BEAT': {
      const pulse = drumBeatPulse(p);
      const colors = [theme.secondary, theme.primary, theme.accent];
      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const rr = 76 + wIdx * 32 + pulse * (28 + wIdx * 14);
        strokeCircle(ctx, stageCx, stageCy, rr, hexRgba(colors[wIdx], (0.75 - wIdx * 0.16) * masterAlpha), 4.2 - wIdx * 0.9);
      }
      break;
    }
    case 'HEART_BUBBLE_POP': {
      for (let hIdx = 0; hIdx < 3; hIdx++) {
        const cycle = (p * 1.5 + hIdx * 0.33) % 1;
        const hr = 56 + cycle * 118;
        const ha = (1 - cycle) * 0.78 * masterAlpha;
        drawHeartStroke(ctx, stageCx, stageCy, hr, hexRgba(hIdx % 2 === 0 ? theme.primary : theme.accent, ha), 3.2);
      }
      break;
    }
    case 'PANDA_BOUNCE': {
      const hopR = 96 + 16 * Math.sin(t * 6);
      ctx.strokeStyle = hexRgba(theme.primary, 0.58 * masterAlpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(stageCx, stageCy + 74, hopR, 12, 0, 0, TAU);
      ctx.stroke();
      drawRadialSpokedRays(ctx, stageCx, stageCy, maxRadius * 0.85, theme.primary, theme.secondary, 8, t * 28, 0.24 * masterAlpha);
      break;
    }
    case 'SWEET_DONUT':
      drawRadialSpokedRays(ctx, stageCx, stageCy, maxRadius * 1.12, theme.primary, theme.secondary, 12, t * 48, 0.34 * masterAlpha);
      break;
    case 'CYBER_GG_NEON': {
      const dirs: Array<[number, string]> = [[1, theme.primary], [-1, theme.secondary]];
      dirs.forEach(([dir, c], idx) => {
        const polyR = 98 + idx * 32;
        ctx.save();
        ctx.translate(stageCx, stageCy);
        ctx.rotate((t * 42 * dir * Math.PI) / 180);
        ctx.beginPath();
        for (let v = 0; v < 6; v++) {
          const a = (v * Math.PI) / 3;
          const vx = Math.cos(a) * polyR;
          const vy = Math.sin(a) * polyR;
          if (v === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.strokeStyle = hexRgba(c, 0.34 * masterAlpha);
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${(0.85 * masterAlpha).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      });
      break;
    }
    case 'DREAM_CASTLE':
    case 'ROYAL_CROWN':
    case 'DIAMOND_PROPOSAL':
    case 'BIRTHDAY_PARTY': {
      drawRadialSpokedRays(ctx, stageCx, stageCy, maxRadius * 1.15, theme.accent, theme.primary, 16, t * 22, 0.34 * masterAlpha);
      for (let s = 0; s < 8; s++) {
        const r = s % 2 === 0 ? 104 : 142;
        const a = t * 1.6 + (s * TAU) / 8;
        drawFourPointStar(
          ctx,
          stageCx + Math.cos(a) * r,
          stageCy + Math.sin(a) * r,
          s % 2 === 0 ? 10 : 7,
          hexRgba(s % 2 === 0 ? theme.accent : '#FFFFFF', 0.92 * masterAlpha),
          t * 95 + s * 45,
        );
      }
      break;
    }
    default:
      drawRadialSpokedRays(ctx, focusX, focusY, maxRadius * 0.96, theme.accent, theme.primary, 10, t * 20, 0.28 * masterAlpha);
      break;
  }
}

/** 绘制全屏舞台动态主演出（火箭焰柱激波、专机彩虹航迹、十连烟花、战鼓音浪、雄狮闪电、派对气球等）。 */
export function drawGiftSpecialMidground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  pose: StageArtworkPose,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  const stageCx = w * 0.5;
  const stageCy = h * STAGE_CENTER_Y_FRAC;
  switch (theme.choreography) {
    case 'ROCKET_LAUNCH':
      drawRocketLaunchShow(ctx, w, h, theme, stageCx, stageCy, pose, p, t, masterAlpha);
      break;
    case 'LOVE_JET':
      drawAirplaneFlightTrail(ctx, w, h, theme, stageCx, stageCy, pose, t, masterAlpha);
      break;
    case 'GALA_FIREWORKS':
      drawMultiShellFireworks(ctx, w, h, theme, p, masterAlpha);
      break;
    case 'BATTLE_DRUM_BEAT':
      drawDrumEqualizerShow(ctx, w, h, theme, stageCx, stageCy, p, t, masterAlpha);
      break;
    case 'GOLDEN_LION_ROAR':
      drawLightningVolley(ctx, w, h, theme, stageCx, stageCy, t, lionRoarIntensity(p) + 0.35, masterAlpha);
      break;
    case 'CYBER_GG_NEON':
      drawLightningVolley(ctx, w, h, theme, stageCx, stageCy, t, 1 - p * 0.45, masterAlpha);
      break;
    case 'DIAMOND_PROPOSAL':
    case 'ROYAL_CROWN':
      drawDiamondPrismCrossAndOrbits(ctx, w, h, theme, stageCx, stageCy, t, masterAlpha);
      break;
    case 'BIRTHDAY_PARTY':
      drawPartyBalloons(ctx, w, h, theme, p, t, masterAlpha);
      break;
    case 'PERFUME_MIST':
      drawPerfumeMistShow(ctx, theme, stageCx, stageCy, p, t, masterAlpha);
      break;
    case 'AROMA_COFFEE':
      drawCoffeeSteamWisps(ctx, theme, stageCx, stageCy, p, t, masterAlpha);
      break;
    case 'DREAM_CASTLE':
      drawCastleFountainsAndRunes(ctx, w, h, theme, stageCx, t, masterAlpha);
      break;
    case 'HEART_BUBBLE_POP':
    case 'OCEAN_HEART':
      drawBubbleColumns(ctx, w, h, theme, p, t, masterAlpha);
      break;
    case 'PANDA_BOUNCE':
      drawBambooSideFrames(ctx, w, h, theme, t, masterAlpha);
      break;
    case 'ROSE_PETAL_STORM':
      drawRoseSilkWaves(ctx, w, theme, stageCy, t, masterAlpha);
      break;
    default:
      break;
  }
}

/** 绘制全屏主题高光粒子群（涵盖花瓣、桃花、竹叶、糖针、泡泡、晶钻、星芒、彩带等 11 类外观）。 */
export function drawThemedParticles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  particles: GiftParticleSpec[],
  p: number,
  t: number,
  masterAlpha: number,
): void {
  const maxBurstRadius = Math.min(w, h) * 0.62;
  for (let idx = 0; idx < particles.length; idx++) {
    const spec = particles[idx];
    const localP = clamp01((p - spec.delayFraction) / Math.max(0.25, 1 - spec.delayFraction));
    if (localP <= 0 || localP >= 1) continue;

    let px: number;
    let py: number;
    if (spec.isRainMode) {
      const baseX = w * spec.startXFrac;
      const baseY = h * spec.startYFrac;
      const driftX =
        spec.startYFrac > 0.7
          ? Math.sin(localP * spec.swayFreq * Math.PI + idx) * spec.swayAmp
          : -localP * w * 0.18 + Math.sin(localP * spec.swayFreq * Math.PI + idx) * spec.swayAmp;
      const moveY =
        spec.startYFrac > 0.7
          ? -localP * h * (0.72 + (idx % 4) * 0.12)
          : localP * h * (0.95 + (idx % 3) * 0.14);
      px = baseX + driftX;
      py = baseY + moveY;
    } else if (spec.isSpiralMode) {
      const swirlAngle = spec.angleRad + localP * 5.2 * Math.PI * (idx % 2 === 0 ? 1 : -1);
      const spiralR = maxBurstRadius * (0.14 + localP * spec.speedFactor * 1.15);
      px = w * spec.startXFrac + Math.cos(swirlAngle) * spiralR;
      py = h * spec.startYFrac + Math.sin(swirlAngle) * spiralR * 0.88;
    } else {
      const burstEase = 1 - Math.pow(1 - localP, 3);
      const dist = maxBurstRadius * spec.speedFactor * burstEase;
      const gravityDrop = localP * localP * maxBurstRadius * 0.55 * spec.gravityFactor;
      const sway = Math.sin(localP * spec.swayFreq * Math.PI + idx) * spec.swayAmp;
      px = w * spec.startXFrac + Math.cos(spec.angleRad) * dist + sway;
      py = h * spec.startYFrac + Math.sin(spec.angleRad) * dist + gravityDrop;
    }

    const twinkle = 0.78 + 0.22 * Math.sin(t * 14 + idx * 1.7);
    const lifeAlpha =
      clamp01(localP < 0.1 ? localP / 0.1 : 1 - (localP - 0.1) / 0.9) * masterAlpha * twinkle;
    const radius = spec.sizeDp * (0.64 + 0.46 * Math.sin(localP * Math.PI));
    const drawColor = hexRgba(spec.color, lifeAlpha);
    const rot = t * 65 * spec.spinSpeed + idx * 29;

    switch (spec.kind) {
      case 'STAR':
        drawFourPointStar(ctx, px, py, radius * 1.25, drawColor, rot);
        break;
      case 'HEART':
        drawHeartShape(ctx, px, py, radius * 1.15, drawColor, lifeAlpha);
        break;
      case 'CONFETTI':
        drawSpinningConfetti(ctx, px, py, radius, drawColor, lifeAlpha, t, spec.spinSpeed, idx);
        break;
      case 'ORB':
        fillCircle(ctx, px, py, radius * 1.7, hexRgba(spec.color, lifeAlpha * 0.35));
        fillCircle(ctx, px, py, radius * 0.6, `rgba(255,255,255,${(lifeAlpha * 0.9).toFixed(3)})`);
        break;
      case 'ROSE_PETAL':
        drawRosePetal(ctx, px, py, radius * 1.25, drawColor, hexRgba(spec.color, lifeAlpha * 0.22), rot, t + idx);
        break;
      case 'BLOSSOM':
        drawPeachBlossom(ctx, px, py, radius * 1.2, drawColor, hexRgba(spec.color, lifeAlpha * 0.2), rot, lifeAlpha);
        break;
      case 'BAMBOO_LEAF':
        drawBambooLeaf(ctx, px, py, radius * 1.35, drawColor, rot);
        break;
      case 'SPRINKLE':
        drawCandySprinkle(ctx, px, py, radius * 1.15, drawColor, rot);
        break;
      case 'BUBBLE':
        drawGlossyBubble(ctx, px, py, radius * 1.45, spec.color, lifeAlpha);
        break;
      case 'DIAMOND_SHARD':
        drawDiamondShard(ctx, px, py, radius * 1.2, drawColor, hexRgba(spec.color, lifeAlpha * 0.24), rot, lifeAlpha);
        break;
      case 'SPARK_STREAK':
        drawSparkStreak(ctx, px, py, radius * 1.8, spec.color, lifeAlpha, spec.angleRad);
        break;
    }
  }
}

/** 绘制左下角礼物横幅上方飘升的星芒与爱心气氛粒子。 */
export function drawRisingBannerParticles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  t: number,
  masterAlpha: number,
): void {
  const palette = [theme.primary, theme.accent, theme.secondary];
  for (let idx = 0; idx < 12; idx++) {
    const cycle = (t * (0.65 + (idx % 3) * 0.18) + idx * 0.21) % 1;
    const px = w * (0.12 + ((idx * 0.073) % 0.78)) + Math.sin(cycle * 5 + idx) * 10;
    const py = h * (1 - cycle);
    const pAlpha = clamp01(Math.sin(cycle * Math.PI) * 0.85) * masterAlpha;
    const pSize = (4.5 + (idx % 4) * 1.8) * (0.6 + 0.4 * Math.sin(cycle * Math.PI));
    const hex = palette[idx % 3];
    if (idx % 2 === 0) {
      drawHeartShape(ctx, px, py, pSize, hexRgba(hex, pAlpha), pAlpha);
    } else {
      drawFourPointStar(ctx, px, py, pSize, hexRgba(hex, pAlpha), cycle * 120);
    }
  }
}

/* ==================== 以下为内部基础几何与分礼物舞台绘制作业 ==================== */

function fillCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  if (r <= 0.1) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
}

function strokeCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  lineWidth: number,
): void {
  if (r <= 0.1) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();
}

function drawAuroraCurtains(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  t: number,
  masterAlpha: number,
): void {
  const colors = [theme.accent, theme.secondary, theme.glow, theme.primary];
  for (let i = 0; i < 6; i++) {
    const xBase = w * (0.1 + i * 0.16) + Math.sin(t * 1.4 + i) * 34;
    const bandW = w * 0.24;
    const topH = h * (0.44 + 0.08 * Math.cos(t * 2 + i));
    const c = colors[i % colors.length];
    const g = ctx.createLinearGradient(0, 0, 0, topH);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.35, hexRgba(c, 0.24 * masterAlpha));
    g.addColorStop(0.7, hexRgba(c, 0.08 * masterAlpha));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(xBase - bandW / 2, 0, bandW, topH);
  }
}

function drawStageSearchlights(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  c1: string,
  c2: string,
  t: number,
  masterAlpha: number,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    const pivotX = fromLeft ? w * (0.08 + Math.floor(i / 2) * 0.14) : w * (0.92 - Math.floor(i / 2) * 0.14);
    const pivotY = h;
    const swing = Math.sin(t * (2.1 + i * 0.3) + i * 1.5) * 24;
    const baseAngle = fromLeft ? -68 + swing : -112 - swing;
    const rad1 = ((baseAngle - 8) * Math.PI) / 180;
    const rad2 = ((baseAngle + 8) * Math.PI) / 180;
    const beamLen = h * 1.08;
    const color = fromLeft ? c1 : c2;
    const g = ctx.createLinearGradient(pivotX, pivotY, pivotX, h * 0.05);
    g.addColorStop(0, hexRgba(color, 0.24 * masterAlpha));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(pivotX + Math.cos(rad1) * beamLen, pivotY + Math.sin(rad1) * beamLen);
    ctx.lineTo(pivotX + Math.cos(rad2) * beamLen, pivotY + Math.sin(rad2) * beamLen);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGoldenLiquidRain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  gold: string,
  t: number,
  masterAlpha: number,
): void {
  ctx.lineCap = 'round';
  for (let idx = 0; idx < 24; idx++) {
    const x = w * ((idx * 0.043 + 0.02) % 1);
    const speed = 0.7 + (idx % 4) * 0.25;
    const cy = ((t * speed + idx * 0.19) % 1.2) * h;
    const len = 36 + (idx % 3) * 26;
    ctx.strokeStyle = hexRgba(gold, 0.42 * masterAlpha);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, cy - len);
    ctx.lineTo(x, cy);
    ctx.stroke();
    fillCircle(ctx, x, cy, 2, `rgba(255,255,255,${(0.72 * masterAlpha).toFixed(3)})`);
  }
}

function drawOceanCausticBeams(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  t: number,
  masterAlpha: number,
): void {
  const seaGrad = ctx.createLinearGradient(0, 0, 0, h);
  seaGrad.addColorStop(0, hexRgba(theme.secondary, 0.24 * masterAlpha));
  seaGrad.addColorStop(0.5, hexRgba(theme.primary, 0.14 * masterAlpha));
  seaGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 5; i++) {
    const topX = w * (0.12 + i * 0.19) + Math.sin(t * 1.3 + i) * 20;
    const botX = topX + w * 0.14;
    const wTop = 18;
    const wBot = 68;
    const beamG = ctx.createLinearGradient(0, 0, 0, h * 0.85);
    beamG.addColorStop(0, hexRgba(theme.accent, 0.18 * masterAlpha));
    beamG.addColorStop(1, 'transparent');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(topX - wTop, 0);
    ctx.lineTo(topX + wTop, 0);
    ctx.lineTo(botX + wBot, h * 0.85);
    ctx.lineTo(botX - wBot, h * 0.85);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRainbowArch(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  masterAlpha: number,
): void {
  const bands = ['#FF3D7F', '#FF9100', '#FFEA00', '#00E676', '#00E5FF', '#D500F9'];
  const cx = w * 0.5;
  const cy = h * (STAGE_CENTER_Y_FRAC + 0.12);
  const baseRadius = Math.min(w, h) * 0.52;
  const pulse = 0.97 + 0.03 * Math.sin(t * 3.2);
  const startRad = (190 * Math.PI) / 180;
  const endRad = (350 * Math.PI) / 180;
  ctx.lineCap = 'round';
  bands.forEach((hex, idx) => {
    const r = (baseRadius - idx * 9) * pulse;
    if (r <= 4) return;
    ctx.strokeStyle = hexRgba(hex, 0.24 * masterAlpha);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startRad, endRad);
    ctx.stroke();

    ctx.strokeStyle = hexRgba(hex, 0.62 * masterAlpha);
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startRad, endRad);
    ctx.stroke();
  });
}

function drawPeachVortexRibbons(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  t: number,
  masterAlpha: number,
): void {
  const cx = w * 0.5;
  const cy = h * STAGE_CENTER_Y_FRAC;
  const minDim = Math.min(w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let arm = 0; arm < 2; arm++) {
    ctx.beginPath();
    const baseRot = arm * Math.PI + t * 2.6;
    for (let step = 0; step <= 38; step++) {
      const frac = step / 38;
      const angle = baseRot + frac * 4.2 * Math.PI;
      const radius = minDim * (0.06 + frac * 0.52);
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius * 0.88;
      if (step === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    const color = arm === 0 ? theme.primary : theme.accent;
    ctx.strokeStyle = hexRgba(color, 0.24 * masterAlpha);
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.strokeStyle = hexRgba(color, 0.58 * masterAlpha);
    ctx.lineWidth = 4.2;
    ctx.stroke();
  }
}

function drawRocketLaunchShow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  pose: StageArtworkPose,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  const rocketX = stageCx + pose.offsetXWidthRatio * w;
  const rocketY = stageCy + pose.offsetYDp;
  ctx.lineCap = 'round';

  if (p < 0.78) {
    if (p > 0.25) {
      for (let s = 0; s < 10; s++) {
        const sx = w * (s % 2 === 0 ? 0.08 + Math.floor(s / 2) * 0.04 : 0.92 - Math.floor(s / 2) * 0.04);
        const cycle = (t * 2.8 + s * 0.17) % 1;
        const sy = cycle * h;
        ctx.strokeStyle = hexRgba(theme.secondary, 0.45 * masterAlpha);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + 68);
        ctx.stroke();
      }
    }
    const trailLen = p < 0.25 ? 115 * (0.45 + p * 3) : 310;
    const tailY = rocketY + 42;
    const endY = Math.min(h, rocketY + trailLen);
    const plumeG = ctx.createLinearGradient(0, tailY, 0, endY);
    plumeG.addColorStop(0, `rgba(255,255,255,${masterAlpha.toFixed(3)})`);
    plumeG.addColorStop(0.35, hexRgba(theme.secondary, masterAlpha));
    plumeG.addColorStop(0.7, hexRgba(theme.primary, masterAlpha));
    plumeG.addColorStop(1, 'transparent');
    ctx.strokeStyle = plumeG;
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(rocketX, tailY);
    ctx.lineTo(rocketX - 18, endY);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255,255,255,${(0.96 * masterAlpha).toFixed(3)})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(rocketX, tailY);
    ctx.lineTo(rocketX, Math.min(h, tailY + trailLen * 0.55));
    ctx.stroke();

    const smokeAlpha = clamp01(masterAlpha * (1 - clamp01((p - 0.35) / 0.35)));
    if (smokeAlpha > 0.02) {
      const baseSmokeY = stageCy + 215;
      for (let s = -4; s <= 4; s++) {
        const spread = (1 + p * 2.4) * Math.abs(s) * 28;
        const sx = stageCx + (s < 0 ? -spread : spread);
        const sy = baseSmokeY + Math.sin(t * 14 + s) * 6;
        const r = (24 + (4 - Math.abs(s)) * 7) * (0.7 + p);
        fillCircle(ctx, sx, sy, r * 1.25, hexRgba(theme.secondary, 0.28 * smokeAlpha));
        fillCircle(ctx, sx, sy, r * 0.85, `rgba(255,255,255,${(0.54 * smokeAlpha).toFixed(3)})`);
      }
    }

    if (p > 0.25) {
      for (let m = 0; m < 3; m++) {
        const mp = clamp01(((p - 0.25) * 2.5 - m * 0.28) % 1);
        const ry = rocketY + 60 + m * 75;
        ctx.strokeStyle = hexRgba(theme.secondary, (1 - mp) * 0.78 * masterAlpha);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(rocketX, ry + 11, 34 + mp * 85, 11 + mp * 10, 0, 0, TAU);
        ctx.stroke();
      }
    }
  } else {
    const burstP = clamp01((p - 0.78) / 0.22);
    const apexX = w * 0.56;
    const apexY = h * 0.2;
    const r = Math.min(w, h) * (0.28 + burstP * 0.48);
    const g = ctx.createRadialGradient(apexX, apexY, 0, apexX, apexY, r);
    g.addColorStop(0, `rgba(255,255,255,${((1 - burstP) * masterAlpha).toFixed(3)})`);
    g.addColorStop(0.5, hexRgba(theme.accent, (1 - burstP) * 0.65 * masterAlpha));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(apexX, apexY, r, 0, TAU);
    ctx.fill();
    strokeCircle(ctx, apexX, apexY, Math.min(w, h) * burstP * 0.56, hexRgba(theme.secondary, (1 - burstP) * masterAlpha), 4);
  }
}

function drawAirplaneFlightTrail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  pose: StageArtworkPose,
  t: number,
  masterAlpha: number,
): void {
  const planeX = stageCx + pose.offsetXWidthRatio * w;
  const planeY = stageCy + pose.offsetYDp;
  const rainbow = [theme.primary, theme.accent, theme.secondary, '#B388FF', '#FFFFFF', theme.primary];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  rainbow.forEach((bandColor, idx) => {
    const ySpread = (idx - 2.5) * 7.5;
    ctx.beginPath();
    for (let step = 0; step <= 18; step++) {
      const frac = step / 18;
      const px = planeX - frac * w * 0.6;
      const py = planeY + frac * h * 0.25 + ySpread + Math.sin(frac * 6 - t * 8) * 5;
      if (step === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = hexRgba(bandColor, 0.26 * pose.alpha * masterAlpha);
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = hexRgba(bandColor, (0.82 - idx * 0.06) * pose.alpha * masterAlpha);
    ctx.lineWidth = 4.5;
    ctx.stroke();
  });

  for (let i = 1; i <= 7; i++) {
    const frac = i / 7.5;
    const hx = planeX - frac * w * 0.48;
    const hy = planeY + frac * h * 0.24 + i * 11 + Math.sin(t * 6 + i) * 4;
    const hr = Math.max(5.5, 13 - i);
    const hex = i % 2 === 0 ? theme.primary : theme.accent;
    drawHeartShape(ctx, hx, hy, hr, hexRgba(hex, 0.9 * pose.alpha), 0.9 * pose.alpha);
  }
}

function drawMultiShellFireworks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  p: number,
  masterAlpha: number,
): void {
  const shells: Array<[number, number, number, number, string]> = [
    [0.0, 0.18, 0.2, 1.12, theme.primary],
    [0.01, 0.82, 0.22, 1.08, theme.secondary],
    [0.03, 0.5, 0.14, 1.22, theme.accent],
    [0.05, 0.22, 0.46, 1.02, theme.glow],
    [0.07, 0.8, 0.48, 1.02, theme.primary],
    [0.24, 0.34, 0.26, 1.15, theme.secondary],
    [0.32, 0.72, 0.24, 1.12, theme.accent],
    [0.42, 0.5, 0.44, 1.18, theme.primary],
    [0.52, 0.22, 0.19, 1.05, theme.glow],
    [0.6, 0.78, 0.36, 1.15, theme.secondary],
  ];
  const minDim = Math.min(w, h);
  ctx.lineCap = 'round';

  shells.forEach(([launchAt, xFrac, peakYFrac, scale, hex], sIdx) => {
    const local = clamp01((p - launchAt) / 0.42);
    if (local <= 0 || local >= 1) return;
    const tx = w * xFrac;
    const ty = h * peakYFrac;
    if (local < 0.16) {
      const rise = local / 0.16;
      const y = h * 0.84 + (ty - h * 0.84) * rise;
      ctx.strokeStyle = hexRgba(hex, 0.45 * masterAlpha);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(tx, Math.min(h, y + 54));
      ctx.lineTo(tx, y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255,255,255,${(0.95 * masterAlpha).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(tx, Math.min(h, y + 42));
      ctx.lineTo(tx, y);
      ctx.stroke();

      fillCircle(ctx, tx, y, 5.5, `rgba(255,255,255,${masterAlpha.toFixed(3)})`);
    } else {
      const boom = clamp01((local - 0.16) / 0.84);
      const eased = 1 - (1 - boom) * (1 - boom);
      const fade = clamp01(1 - boom * boom) * masterAlpha;
      const maxR = minDim * 0.3 * scale;
      const gR = maxR * (0.45 + 0.55 * eased);
      const boomG = ctx.createRadialGradient(tx, ty, 0, tx, ty, gR);
      boomG.addColorStop(0, `rgba(255,255,255,${(fade * 0.65).toFixed(3)})`);
      boomG.addColorStop(0.5, hexRgba(hex, fade * 0.38));
      boomG.addColorStop(1, 'transparent');
      ctx.fillStyle = boomG;
      ctx.beginPath();
      ctx.arc(tx, ty, gR, 0, TAU);
      ctx.fill();

      const rays = 24;
      for (let r = 0; r < rays; r++) {
        const a = (r * TAU) / rays + sIdx * 0.26;
        const distInner = maxR * eased * 0.22;
        const distOuter = maxR * eased * (r % 2 === 0 ? 1 : 0.72);
        const drop = boom * boom * 32;
        const sx = tx + Math.cos(a) * distInner;
        const sy = ty + Math.sin(a) * distInner + drop * 0.25;
        const ex = tx + Math.cos(a) * distOuter;
        const ey = ty + Math.sin(a) * distOuter + drop;
        const rc = r % 3 === 0 ? hex : r % 3 === 1 ? theme.accent : '#FFFFFF';
        ctx.strokeStyle = hexRgba(rc, fade * 0.38);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.strokeStyle = hexRgba(rc, fade * 0.96);
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        fillCircle(ctx, ex, ey, 3.2, `rgba(255,255,255,${fade.toFixed(3)})`);
      }
      strokeCircle(ctx, tx, ty, maxR * eased * 0.82, hexRgba(hex, fade * 0.55), 2.6);
    }
  });
}

function drawDrumEqualizerShow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  const pulse = drumBeatPulse(p);
  const minDim = Math.min(w, h);
  if (pulse > 0.04) {
    const r = minDim * (0.2 + (1 - pulse) * 0.38);
    strokeCircle(ctx, stageCx, stageCy, r, hexRgba(theme.secondary, pulse * 0.35 * masterAlpha), 14);
    strokeCircle(ctx, stageCx, stageCy, r, `rgba(255,255,255,${(pulse * 0.9 * masterAlpha).toFixed(3)})`, 4);
  }
  ctx.lineCap = 'round';
  [-38, 38].forEach((tilt, idx) => {
    ctx.save();
    ctx.translate(stageCx, stageCy);
    ctx.rotate(((tilt + Math.sin(t * 14 + idx * 2) * 14) * Math.PI) / 180);
    ctx.strokeStyle = hexRgba(idx === 0 ? theme.primary : theme.secondary, 0.65 * masterAlpha);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 132, (-35 * Math.PI) / 180, (35 * Math.PI) / 180);
    ctx.stroke();
    ctx.restore();
  });

  const bars = 28;
  const barGap = w / (bars + 1);
  for (let b = 0; b < bars; b++) {
    const wave = Math.abs(Math.sin(t * 11 + b * 0.52));
    const barH = 24 + wave * 74 + pulse * 96;
    const bx = barGap * (b + 0.5);
    const c = b % 3 === 0 ? theme.primary : b % 3 === 1 ? theme.secondary : theme.accent;
    fillRoundRect(ctx, bx - barGap * 0.42, h - barH - 4, barGap * 0.84, barH + 4, 6, hexRgba(c, 0.28 * masterAlpha));
    fillRoundRect(ctx, bx - barGap * 0.25, h - barH, barGap * 0.5, barH, 4, hexRgba(c, 0.82 * masterAlpha));
    fillRoundRect(ctx, bx - barGap * 0.28, h - barH - 7, barGap * 0.56, 3, 2, `rgba(255,255,255,${(0.92 * masterAlpha).toFixed(3)})`);
  }
}

function drawLightningVolley(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  t: number,
  intensity: number,
  masterAlpha: number,
): void {
  const alpha = Math.max(0.32, clamp01(intensity)) * masterAlpha;
  const boltCount = 12;
  const tick = Math.floor(t * 15);
  const rng = createRng(tick * 131 + hashString(theme.choreography));
  const maxR = Math.min(w, h) * 0.62;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let b = 0; b < boltCount; b++) {
    const baseAngle = (b * TAU) / boltCount + rng() * 0.22;
    ctx.beginPath();
    ctx.moveTo(stageCx, stageCy);
    const segments = 6;
    for (let s = 1; s <= segments; s++) {
      const dist = maxR * (s / segments);
      const a = baseAngle + (rng() - 0.5) * 0.34;
      ctx.lineTo(stageCx + Math.cos(a) * dist, stageCy + Math.sin(a) * dist);
    }
    const color = b % 2 === 0 ? theme.accent : theme.secondary;
    ctx.strokeStyle = hexRgba(color, 0.34 * alpha);
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.strokeStyle = hexRgba(color, 0.92 * alpha);
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${(0.96 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

function drawDiamondPrismCrossAndOrbits(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  t: number,
  masterAlpha: number,
): void {
  const flarePulse = (0.62 + 0.38 * Math.sin(t * 8)) * masterAlpha;
  const flareW = w * 0.96;
  const flareH = h * 0.48;
  const hGrad = ctx.createLinearGradient(stageCx - flareW / 2, 0, stageCx + flareW / 2, 0);
  hGrad.addColorStop(0, 'transparent');
  hGrad.addColorStop(0.28, hexRgba(theme.secondary, 0.85 * flarePulse));
  hGrad.addColorStop(0.5, `rgba(255,255,255,${flarePulse.toFixed(3)})`);
  hGrad.addColorStop(0.72, hexRgba(theme.primary, 0.85 * flarePulse));
  hGrad.addColorStop(1, 'transparent');
  ctx.strokeStyle = hGrad;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(stageCx - flareW / 2, stageCy);
  ctx.lineTo(stageCx + flareW / 2, stageCy);
  ctx.stroke();

  const vGrad = ctx.createLinearGradient(0, stageCy - flareH / 2, 0, stageCy + flareH / 2);
  vGrad.addColorStop(0, 'transparent');
  vGrad.addColorStop(0.35, hexRgba(theme.accent, 0.85 * flarePulse));
  vGrad.addColorStop(0.6, `rgba(255,255,255,${flarePulse.toFixed(3)})`);
  vGrad.addColorStop(1, 'transparent');
  ctx.strokeStyle = vGrad;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(stageCx, stageCy - flareH / 2);
  ctx.lineTo(stageCx, stageCy + flareH / 2);
  ctx.stroke();

  [-28, 28].forEach((deg, idx) => {
    ctx.save();
    ctx.translate(stageCx, stageCy);
    ctx.rotate(((deg + Math.sin(t * 2.2 + idx) * 9) * Math.PI) / 180);
    const c = idx === 0 ? theme.primary : theme.secondary;
    ctx.strokeStyle = hexRgba(c, 0.28 * masterAlpha);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 152, 48, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = hexRgba(c, 0.82 * masterAlpha);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  });
}

function drawPartyBalloons(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  const colors = [theme.primary, theme.secondary, theme.accent, theme.glow, '#A855F7'];
  for (let i = 0; i < 10; i++) {
    const progress = clamp01(p * 1.1 - (i % 4) * 0.08);
    if (progress <= 0) continue;
    const side = i % 2 === 0 ? 0.08 + Math.floor(i / 2) * 0.06 : 0.92 - Math.floor(i / 2) * 0.06;
    const x = w * side + Math.sin(t * 3.5 + i) * 14;
    const y = h * (0.98 - progress * 0.96);
    const rx = 14;
    const ry = 18;
    ctx.fillStyle = hexRgba(colors[i % colors.length], 0.85 * masterAlpha);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    fillCircle(ctx, x - rx * 0.35, y - ry * 0.4, 3, `rgba(255,255,255,${(0.65 * masterAlpha).toFixed(3)})`);
    ctx.strokeStyle = `rgba(255,255,255,${(0.45 * masterAlpha).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y + ry);
    ctx.lineTo(x + Math.sin(t * 5 + i) * 5, y + ry + 26);
    ctx.stroke();
  }
}

function drawPerfumeMistShow(
  ctx: CanvasRenderingContext2D,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  for (let i = 0; i < 8; i++) {
    const angle = (i * TAU) / 8 + t * 0.8;
    const dist = 45 + (i % 3) * 38 + p * 85;
    const px = stageCx + Math.cos(angle) * dist;
    const py = stageCy + Math.sin(angle) * dist * 0.82;
    const r = 36 + (i % 2) * 22;
    const color = i % 2 === 0 ? theme.primary : theme.secondary;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, hexRgba(color, 0.22 * masterAlpha));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
}

function drawCoffeeSteamWisps(
  ctx: CanvasRenderingContext2D,
  theme: GiftThemeSpec,
  stageCx: number,
  stageCy: number,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = hexRgba(theme.accent, 0.45 * masterAlpha * (1 - p * 0.25));
  ctx.lineWidth = 4;
  for (let i = -2; i <= 2; i++) {
    const baseX = stageCx + i * 24;
    const baseY = stageCy - 42;
    ctx.beginPath();
    for (let step = 0; step <= 20; step++) {
      const frac = step / 20;
      const sx = baseX + Math.sin(frac * 5 - t * 4 + i) * 14;
      const sy = baseY - frac * 170;
      if (step === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }
}

function drawCastleFountainsAndRunes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  stageCx: number,
  t: number,
  masterAlpha: number,
): void {
  [-1, 1].forEach((side) => {
    const originX = stageCx + side * w * 0.34;
    const originY = h * 0.72;
    for (let k = 0; k < 8; k++) {
      const cycle = (t * 1.4 + k * 0.125) % 1;
      const spreadX = side * cycle * 26 * ((k % 3) - 1);
      const py = originY - cycle * h * 0.44;
      drawFourPointStar(
        ctx,
        originX + spreadX,
        py,
        7 * (1 - cycle * 0.5),
        hexRgba(theme.primary, (1 - cycle) * 0.9 * masterAlpha),
        t * 140 + k * 30,
      );
    }
  });
}

function drawBubbleColumns(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  p: number,
  t: number,
  masterAlpha: number,
): void {
  for (let idx = 0; idx < 16; idx++) {
    const cycle = (p * 1.1 + idx * 0.09) % 1;
    const xFrac = 0.08 + ((idx * 17) % 86) / 100;
    const x = w * xFrac + Math.sin(t * 3.2 + idx) * 18;
    const y = h * (0.98 - cycle * 0.96);
    const r = (16 + (idx % 4) * 8) * (0.75 + 0.25 * Math.sin(t * 4 + idx));
    const c = idx % 3 === 0 ? theme.primary : idx % 3 === 1 ? theme.secondary : theme.accent;
    drawGlossyBubble(ctx, x, y, r, c, clamp01(Math.sin(cycle * Math.PI) * 0.88) * masterAlpha);
  }
}

function drawBambooSideFrames(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: GiftThemeSpec,
  t: number,
  masterAlpha: number,
): void {
  ctx.lineCap = 'round';
  [-1, 1].forEach((side) => {
    const sway = Math.sin(t * 2.4 + side) * 14;
    const baseX = side < 0 ? w * 0.06 : w * 0.94;
    const topX = baseX - side * 12 + sway;
    ctx.strokeStyle = hexRgba(theme.primary, 0.28 * masterAlpha);
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(baseX, h * 0.92);
    ctx.lineTo(topX, h * 0.16);
    ctx.stroke();

    ctx.strokeStyle = hexRgba(theme.glow, 0.78 * masterAlpha);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(baseX, h * 0.92);
    ctx.lineTo(topX, h * 0.16);
    ctx.stroke();

    for (let node = 1; node <= 4; node++) {
      const frac = node / 5;
      const nx = baseX + (topX - baseX) * frac;
      const ny = h * (0.92 - 0.76 * frac);
      drawBambooLeaf(ctx, nx - side * 18, ny, 16, hexRgba(theme.primary, 0.88 * masterAlpha), side * 32 + sway);
      drawBambooLeaf(ctx, nx - side * 10, ny + 14, 13, hexRgba(theme.accent, 0.78 * masterAlpha), -side * 24);
    }
  });
}

function drawRoseSilkWaves(
  ctx: CanvasRenderingContext2D,
  w: number,
  theme: GiftThemeSpec,
  stageCy: number,
  t: number,
  masterAlpha: number,
): void {
  ctx.lineCap = 'round';
  for (let wave = 0; wave < 2; wave++) {
    const yOffset = (wave - 0.5) * 86;
    ctx.beginPath();
    for (let step = 0; step <= 24; step++) {
      const frac = step / 24;
      const x = w * frac;
      const y = stageCy + yOffset + Math.sin(frac * 2.5 * Math.PI + t * 3.4 + wave * 1.8) * 48;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const color = wave === 0 ? theme.primary : theme.secondary;
    ctx.strokeStyle = hexRgba(color, 0.24 * masterAlpha);
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.strokeStyle = hexRgba(color, 0.62 * masterAlpha);
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }
}

function drawRadialSpokedRays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxRadius: number,
  primary: string,
  secondary: string,
  count: number,
  rotDeg: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotDeg * Math.PI) / 180);
  for (let i = 0; i < count; i++) {
    const angleDeg = i * (360 / count);
    const isEven = i % 2 === 0;
    const rayLen = maxRadius * (isEven ? 1.08 : 0.78);
    const halfSpreadDeg = isEven ? 7.5 : 5;
    const a1 = ((angleDeg - halfSpreadDeg) * Math.PI) / 180;
    const a2 = ((angleDeg + halfSpreadDeg) * Math.PI) / 180;
    const c = isEven ? primary : secondary;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rayLen);
    grad.addColorStop(0, hexRgba(c, alpha));
    grad.addColorStop(0.55, hexRgba(c, alpha * 0.28));
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a1) * rayLen, Math.sin(a1) * rayLen);
    ctx.lineTo(Math.cos(a2) * rayLen, Math.sin(a2) * rayLen);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  rotationDeg = 0,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  const inner = radius * 0.26;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  ctx.quadraticCurveTo(inner * 0.4, -inner * 0.4, radius, 0);
  ctx.quadraticCurveTo(inner * 0.4, inner * 0.4, 0, radius);
  ctx.quadraticCurveTo(-inner * 0.4, inner * 0.4, -radius, 0);
  ctx.quadraticCurveTo(-inner * 0.4, -inner * 0.4, 0, -radius);
  ctx.closePath();
  ctx.fill();
  fillCircle(ctx, 0, 0, radius * 0.22, 'rgba(255,255,255,0.85)');
  ctx.restore();
}

function traceHeartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  const w = radius * 1.15;
  const h = radius * 1.15;
  ctx.beginPath();
  ctx.moveTo(cx, cy + h * 0.72);
  ctx.bezierCurveTo(cx - w * 1.15, cy + h * 0.1, cx - w * 0.65, cy - h * 0.85, cx, cy - h * 0.28);
  ctx.bezierCurveTo(cx + w * 0.65, cy - h * 0.85, cx + w * 1.15, cy + h * 0.1, cx, cy + h * 0.72);
  ctx.closePath();
}

function drawHeartShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = 1;
  fillCircle(ctx, cx, cy, radius * 1.35, color.replace(/[\d.]+\)$/, `${(clamp01(alpha) * 0.24).toFixed(3)})`));
  ctx.fillStyle = color;
  traceHeartPath(ctx, cx, cy, radius);
  ctx.fill();
  ctx.restore();
}

function drawHeartStroke(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number,
): void {
  traceHeartPath(ctx, cx, cy, radius);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color.replace(/[\d.]+\)$/, (m) => `${(parseFloat(m) * 0.35).toFixed(3)})`);
  ctx.lineWidth = lineWidth * 2.8;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
): void {
  const cr = Math.min(r, w / 2, h / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.arcTo(x + w, y, x + w, y + h, cr);
  ctx.arcTo(x + w, y + h, x, y + h, cr);
  ctx.arcTo(x, y + h, x, y, cr);
  ctx.arcTo(x, y, x + w, y, cr);
  ctx.closePath();
  ctx.fill();
}

function drawSpinningConfetti(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha: number,
  t: number,
  spinSpeed: number,
  seed: number,
): void {
  const tilt = Math.cos(t * spinSpeed + seed);
  const halfW = radius * 0.95;
  const halfH = Math.max(1.5, radius * 0.52 * Math.abs(tilt));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((((t * 55 * spinSpeed + seed * 37) % 360) * Math.PI) / 180);
  fillRoundRect(ctx, -halfW, -halfH, halfW * 2, halfH * 2, halfH * 0.5, color);
  ctx.strokeStyle = `rgba(255,255,255,${clamp01(alpha * 0.6).toFixed(3)})`;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-halfW * 0.5, 0);
  ctx.lineTo(halfW * 0.5, 0);
  ctx.stroke();
  ctx.restore();
}

function drawRosePetal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  haloColor: string,
  rotationDeg: number,
  phase: number,
): void {
  const flutter = 0.45 + 0.55 * Math.abs(Math.cos(phase));
  fillCircle(ctx, cx, cy, radius * 1.45, haloColor);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  const w = radius * 0.95 * flutter;
  const h = radius * 1.25;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.bezierCurveTo(w * 1.2, -h * 0.35, w, h * 0.7, 0, h);
  ctx.bezierCurveTo(-w, h * 0.7, -w * 1.2, -h * 0.35, 0, -h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPeachBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  haloColor: string,
  rotationDeg: number,
  alpha: number,
): void {
  fillCircle(ctx, cx, cy, radius * 1.4, haloColor);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.fillStyle = color;
  for (let p = 0; p < 5; p++) {
    ctx.save();
    ctx.rotate((p * 72 * Math.PI) / 180);
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.59, radius * 0.34, radius * 0.46, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  fillCircle(ctx, 0, 0, radius * 0.24, `rgba(255,238,88,${clamp01(alpha).toFixed(3)})`);
  ctx.restore();
}

function drawBambooLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  rotationDeg: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.quadraticCurveTo(0, -radius * 0.55, radius, 0);
  ctx.quadraticCurveTo(0, radius * 0.55, -radius, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCandySprinkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  rotationDeg: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  fillRoundRect(ctx, -radius, -radius * 0.32, radius * 2, radius * 0.64, radius * 0.32, color);
  ctx.restore();
}

function drawGlossyBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  hex: string,
  alpha: number,
): void {
  fillCircle(ctx, cx, cy, radius, hexRgba(hex, alpha * 0.3));
  strokeCircle(ctx, cx, cy, radius, hexRgba(hex, alpha * 0.92), 2.2);
  fillCircle(ctx, cx - radius * 0.35, cy - radius * 0.35, radius * 0.24, `rgba(255,255,255,${clamp01(alpha * 0.88).toFixed(3)})`);
}

function drawDiamondShard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  haloColor: string,
  rotationDeg: number,
  alpha: number,
): void {
  fillCircle(ctx, cx, cy, radius * 1.3, haloColor);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  ctx.lineTo(radius * 0.62, 0);
  ctx.lineTo(0, radius);
  ctx.lineTo(-radius * 0.62, 0);
  ctx.closePath();
  ctx.fill();
  fillCircle(ctx, 0, 0, radius * 0.22, `rgba(255,255,255,${clamp01(alpha * 0.85).toFixed(3)})`);
  ctx.restore();
}

function drawSparkStreak(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  hex: string,
  alpha: number,
  angleRad: number,
): void {
  const dx = Math.cos(angleRad) * radius;
  const dy = Math.sin(angleRad) * radius;
  ctx.lineCap = 'round';
  ctx.strokeStyle = hexRgba(hex, alpha * 0.35);
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(cx - dx, cy - dy);
  ctx.lineTo(cx + dx, cy + dy);
  ctx.stroke();

  ctx.strokeStyle = hexRgba(hex, alpha);
  ctx.lineWidth = 2.8;
  ctx.stroke();

  fillCircle(ctx, cx + dx, cy + dy, 2.8, `rgba(255,255,255,${clamp01(alpha).toFixed(3)})`);
}
