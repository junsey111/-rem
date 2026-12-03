import type { CreatorMoneyRules } from '@/types/platform';

/** 格式化分值为人民币金额（保留两位小数并去除末尾多余 0 或保持两位规范） */
export function formatRmb(fen: number | null | undefined): string {
  if (fen === null || fen === undefined || !Number.isFinite(fen)) return '待配置';
  const sign = fen < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(fen));
  const yuan = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${sign}¥${yuan}.${rem}`;
}

/** 将钻石单位按平台规则换算为毛收益（分），严格向下取整对齐服务端 BigInteger 语义 */
export function creatorGrossFen(
  units: number | null | undefined,
  rules: CreatorMoneyRules | null,
): number | null {
  if (units === 0) return 0;
  if (
    units === null ||
    units === undefined ||
    !Number.isFinite(units) ||
    units < 0 ||
    !rules ||
    rules.diamondUnits <= 0 ||
    rules.fiatFen <= 0
  ) {
    return null;
  }
  const res = (BigInt(Math.trunc(units)) * BigInt(rules.fiatFen)) / BigInt(rules.diamondUnits);
  return Number(res);
}

/** 格式化主播钻石对应的可兑换人民币文本 */
export function formatCreatorRmb(
  units: number | null | undefined,
  rules: CreatorMoneyRules | null,
): string {
  return formatRmb(creatorGrossFen(units, rules));
}

/** 解析用户输入的人民币元金额（最多两位小数）为正整数分 */
export function yuanInputFen(input: string): number | null {
  const clean = input.trim();
  if (!/^(?:[0-9]{1,12}(?:\.[0-9]{0,2})?|\.[0-9]{1,2})$/.test(clean)) return null;
  const [intPart = '0', decPart = ''] = clean.split('.');
  const paddedDec = (decPart + '00').slice(0, 2);
  const fen = Number(BigInt(intPart || '0') * 100n + BigInt(paddedDec));
  return Number.isSafeInteger(fen) && fen > 0 ? fen : null;
}

/**
 * 反推能够精确对应目标“分”金额的最小钻石单位数，不可整除时拒绝而非静默四舍五入。
 */
export function withdrawalUnitsForFen(
  fen: number | null | undefined,
  rules: CreatorMoneyRules | null,
): number | null {
  if (!fen || fen <= 0 || !rules || rules.diamondUnits <= 0 || rules.fiatFen <= 0) return null;
  const divisor = BigInt(rules.fiatFen);
  const numerator = BigInt(Math.trunc(fen)) * BigInt(rules.diamondUnits);
  const unitsBig = (numerator + divisor - 1n) / divisor;
  const units = Number(unitsBig);
  if (
    !Number.isSafeInteger(units) ||
    units < rules.minimumDiamonds ||
    units > 1_000_000_000_000
  ) {
    return null;
  }
  return creatorGrossFen(units, rules) === Math.trunc(fen) ? units : null;
}

/** 根据毛收益分与费率基点计算手续费（分） */
export function creatorFeeFen(grossFen: number, rules: CreatorMoneyRules): number {
  const res = (BigInt(Math.trunc(grossFen)) * BigInt(rules.platformFeeBps)) / 10000n;
  return Number(res);
}

/** 统一业务状态中文文案映射 */
export function businessStatusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: '待审核',
    APPROVED: '已通过',
    REJECTED: '已驳回',
    PAID: '已登记支付',
    RESOLVED: '已处理',
    DISMISSED: '不予处理',
    ACCEPTED: '连麦中',
    ACTIVE: '连麦中',
    MUTED: '已禁言',
    REMOVED: '已移除',
    LEFT: '已退出',
    ENDED: '已结束',
    OPEN: '进行中',
    CLOSED: '已结束',
    CREDITED: '已到账',
    EXPIRED: '已超时',
  };
  return map[status.toUpperCase()] || status;
}

/** 将 ISO 时间格式化为友好相对时间 */
export function formatRelativeTime(iso: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso.replace('T', ' ').slice(0, 16);
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

/** 格式化时长秒数为 MM:SS 或 HH:MM:SS */
export function formatDuration(seconds: number): string {
  const clean = Math.max(0, Math.floor(seconds));
  const h = Math.floor(clean / 3600);
  const m = Math.floor((clean % 3600) / 60);
  const s = clean % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
