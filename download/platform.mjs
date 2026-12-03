export function detectDevice({ userAgent = '', platform = '', maxTouchPoints = 0, userAgentData } = {}) {
  const ios = /iPhone|iPad|iPod/i.test(userAgent) || (/Mac/i.test(platform || userAgent) && maxTouchPoints > 1);
  const android = !ios && /Android/i.test(`${userAgent} ${userAgentData?.platform || ''}`);
  return {
    platform: ios ? 'ios' : android ? 'android' : 'desktop',
    embedded: /MicroMessenger|\bQQ\/|Weibo|DingTalk|AlipayClient/i.test(userAgent),
  };
}

export function resolveHttpUrl(value, base) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim(), base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
