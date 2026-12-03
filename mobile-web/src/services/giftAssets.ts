import { resolveApiMediaUrl } from '@/api/client';
import type { Gift } from '@/types/platform';

/** 礼物本地 3D 图标回退列表（与 Android QumiGiftPicker.kt demoGiftCatalog 完全对齐：火箭最贵、飞机其次） */
export const DEMO_GIFT_CATALOG: Gift[] = [
  { id: 'ROSE', name: '玫瑰', coinPrice: 1, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'recommend' },
  { id: 'PANDA', name: '爱心熊猫', coinPrice: 33, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'recommend' },
  { id: 'HEART', name: '爱心泡泡', coinPrice: 52, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'heart' },
  { id: 'FIREWORK', name: '星光烟火', coinPrice: 399, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'party' },
  { id: 'BOUQUET', name: '桃花运', coinPrice: 520, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'heart' },
  { id: 'CAKE', name: '生日派对', coinPrice: 888, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'party' },
  { id: 'RING', name: '爱心钻戒', coinPrice: 1314, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'party' },
  { id: 'CROWN', name: '璀璨皇冠', coinPrice: 1888, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'recommend' },
  { id: 'CASTLE', name: '梦幻城堡', coinPrice: 1999, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'premium' },
  { id: 'GEM', name: '海洋之心', coinPrice: 2599, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'premium' },
  { id: 'AIRPLANE', name: '私人飞机', coinPrice: 3999, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'premium' },
  { id: 'ROCKET', name: '星舰火箭', coinPrice: 5999, diamonds: 0, effectType: 'none', effectUrl: '', effectVideoMode: '', effectMd5: '', iconUrl: '', category: 'premium' },
];

/** 演示房间合并服务端与内置旗舰礼物：若接口暂未返回飞机/火箭则自动补齐，保持火箭最贵、飞机其次 */
export function mergeDemoGiftCatalog(remoteGifts: Gift[]): Gift[] {
  if (remoteGifts.length === 0) return DEMO_GIFT_CATALOG;
  const hasAirplane = remoteGifts.some((g) => g.id.toUpperCase() === 'AIRPLANE');
  const hasRocket = remoteGifts.some((g) => g.id.toUpperCase() === 'ROCKET');
  if (hasAirplane && hasRocket) return [...remoteGifts].sort((a, b) => a.coinPrice - b.coinPrice);
  const baseMax = remoteGifts
    .filter((g) => {
      const upper = g.id.toUpperCase();
      return upper !== 'AIRPLANE' && upper !== 'ROCKET';
    })
    .reduce((max, g) => Math.max(max, g.coinPrice), 1999);
  const airplane =
    remoteGifts.find((g) => g.id.toUpperCase() === 'AIRPLANE') ?? {
      id: 'AIRPLANE',
      name: 'Airplane',
      coinPrice: Math.max(3999, baseMax + 1000),
      diamonds: 0,
      effectType: 'none' as const,
      effectUrl: '',
      effectVideoMode: '',
      effectMd5: '',
      iconUrl: '',
      category: 'premium' as const,
    };
  const rocketPrice = Math.max(5999, airplane.coinPrice + 2000);
  const extras: Gift[] = [];
  if (!hasAirplane) extras.push(airplane);
  if (!hasRocket) {
    extras.push({
      id: 'ROCKET',
      name: 'Rocket',
      coinPrice: rocketPrice,
      diamonds: 0,
      effectType: 'none',
      effectUrl: '',
      effectVideoMode: '',
      effectMd5: '',
      iconUrl: '',
      category: 'premium',
    });
  }
  return [...remoteGifts, ...extras].sort((a, b) => a.coinPrice - b.coinPrice);
}

/** 本地静态 3D 礼物图路径映射（1:1 对齐 QumiGiftPicker.kt giftArt） */
export function localGiftArtUrl(gift: Pick<Gift, 'id' | 'name'>): string {
  const id = gift.id.trim().toLowerCase();
  const name = gift.name.trim().toLowerCase();
  const key = `${id} ${name}`;
  const tokens = key.split(/[\s_-]+/);

  if (id === 'coffee' || key.includes('coffee')) return '/assets/gift_coffee.png';
  if (id === 'cloud' || key.includes('cloud')) return '/assets/gift_cloud.png';
  if (id === 'donut' || key.includes('donut')) return '/assets/gift_doughnut.png';
  if (id === 'perfume' || key.includes('perfume')) return '/assets/gift_perfume.png';
  if (id === 'drum' || key.includes('drum')) return '/assets/gift_drum.png';
  if (id === 'lion' || key.includes('lion')) return '/assets/gift_lion.png';
  if (id === 'gg' || name === 'gg' || tokens.includes('gg')) return '/assets/gift_gg.png';
  if (key.includes('rose') || key.includes('玫瑰')) return '/assets/gift_rose.png';
  if (key.includes('panda') || key.includes('熊猫')) return '/assets/gift_panda.png';
  if (key.includes('rocket') || key.includes('火箭')) return '/assets/gift_rocket.png';
  if (key.includes('ring') || key.includes('钻戒')) return '/assets/gift_ring.png';
  if (key.includes('heart') || key.includes('爱心')) return '/assets/gift_sparkling_heart.png';
  if (key.includes('crown') || key.includes('皇冠')) return '/assets/gift_crown.png';
  if (key.includes('castle') || key.includes('城堡')) return '/assets/gift_castle.png';
  if (key.includes('gem') || key.includes('钻石') || key.includes('海洋')) return '/assets/gift_gem_stone.png';
  if (key.includes('firework') || key.includes('烟火')) return '/assets/gift_fireworks.png';
  if (key.includes('cake') || key.includes('生日')) return '/assets/gift_birthday_cake.png';
  if (key.includes('airplane') || key.includes('告白') || key.includes('飞机')) return '/assets/gift_airplane.png';
  if (key.includes('bouquet') || key.includes('桃花')) return '/assets/gift_bouquet.png';
  return '/assets/gift_bouquet.png';
}

/** 优先解析服务端配置图标，失败时自动回退至本地高清图 */
export function resolveGiftIconUrl(gift: Gift): string {
  const remote = resolveApiMediaUrl(gift.iconUrl);
  return remote || localGiftArtUrl(gift);
}
