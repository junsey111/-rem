import assert from 'node:assert/strict';
import { detectDevice, resolveHttpUrl } from './platform.mjs';

for (const [input, expected] of [
  [{ userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' }, 'android'],
  [{ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }, 'ios'],
  [{ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }, 'ios'],
  [{ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 }, 'ios'],
  [{ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', platform: 'MacIntel', maxTouchPoints: 0 }, 'desktop'],
  [{ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, 'desktop'],
  [{ userAgent: '', userAgentData: { platform: 'Android' } }, 'android'],
  [{}, 'desktop'],
]) assert.equal(detectDevice(input).platform, expected);
assert.equal(detectDevice({ userAgent: 'Android MicroMessenger/8.0' }).embedded, true);
assert.equal(detectDevice({ userAgent: 'iPhone QQ/9.0' }).embedded, true);
assert.equal(detectDevice({ userAgent: 'Android Chrome/130 Mobile' }).embedded, false);
assert.equal(resolveHttpUrl('/apk/app.apk', 'https://live.test/version.json'), 'https://live.test/apk/app.apk');
assert.equal(resolveHttpUrl('app.apk', 'https://live.test/updates/version.json'), 'https://live.test/updates/app.apk');
assert.equal(resolveHttpUrl('javascript:alert(1)', 'https://live.test/'), null);
assert.equal(resolveHttpUrl('https://user:pass@live.test/', 'https://live.test/'), null);
assert.equal(resolveHttpUrl('', 'https://live.test/'), null);
console.log('Download page: device detection and download URL checks passed.');
