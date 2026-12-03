import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

/**
 * XML 字符转义，确保描述文件配置安全有效。
 */
function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * 基于固定命名空间生成确定性 UUID v4 形态标识，避免每次构建反复变动导致重复安装描述文件。
 */
function deterministicUuid(seed) {
  const hash = crypto.createHash('sha256').update(seed).digest();
  hash[6] = (hash[6] & 0x0f) | 0x40;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`.toUpperCase();
}

/**
 * 校验并规范化 WebClip 目标入口 URL，仅允许 http/https 协议。
 */
export function normalizeWebClipUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`无效的 WebClip 协议: ${parsed.protocol}`);
  }
  return parsed.toString();
}

/**
 * 生成 iOS Apple Configuration Profile (.mobileconfig) XML 文本。
 */
export function buildMobileConfigXml({
  targetUrl,
  iconBase64,
  label = '现场',
  displayName = '现场 iOS 桌面版',
  organization = '现场 LiveRoom',
  description = '安装后在主屏幕生成“现场”全屏独立图标，无需签名或安装 IPA 即可直达直播间。',
  identifier = 'cn.liveroom.webclip',
}) {
  const safeUrl = normalizeWebClipUrl(targetUrl);
  const rootUuid = deterministicUuid(`${identifier}:root`);
  const clipUuid = deterministicUuid(`${identifier}:clip`);
  // 每 76 字符换行，符合 Apple plist <data> Base64 排版规范
  const wrappedIcon = iconBase64.replace(/(.{76})/g, '$1\n\t\t\t');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>PayloadContent</key>
\t<array>
\t\t<dict>
\t\t\t<key>FullScreen</key>
\t\t\t<true/>
\t\t\t<key>Icon</key>
\t\t\t<data>
\t\t\t${wrappedIcon}
\t\t\t</data>
\t\t\t<key>IgnoreManifestScope</key>
\t\t\t<false/>
\t\t\t<key>IsRemovable</key>
\t\t\t<true/>
\t\t\t<key>Label</key>
\t\t\t<string>${escapeXml(label)}</string>
\t\t\t<key>PayloadDescription</key>
\t\t\t<string>添加“${escapeXml(label)}”全屏桌面图标</string>
\t\t\t<key>PayloadDisplayName</key>
\t\t\t<string>${escapeXml(label)}</string>
\t\t\t<key>PayloadIdentifier</key>
\t\t\t<string>${escapeXml(identifier)}.webclip.${clipUuid}</string>
\t\t\t<key>PayloadType</key>
\t\t\t<string>com.apple.webClip.managed</string>
\t\t\t<key>PayloadUUID</key>
\t\t\t<string>${clipUuid}</string>
\t\t\t<key>PayloadVersion</key>
\t\t\t<integer>1</integer>
\t\t\t<key>Precomposed</key>
\t\t\t<true/>
\t\t\t<key>URL</key>
\t\t\t<string>${escapeXml(safeUrl)}</string>
\t\t</dict>
\t</array>
\t<key>PayloadDescription</key>
\t<string>${escapeXml(description)}</string>
\t<key>PayloadDisplayName</key>
\t<string>${escapeXml(displayName)}</string>
\t<key>PayloadIdentifier</key>
\t<string>${escapeXml(identifier)}</string>
\t<key>PayloadOrganization</key>
\t<string>${escapeXml(organization)}</string>
\t<key>PayloadRemovalDisallowed</key>
\t<false/>
\t<key>PayloadType</key>
\t<string>Configuration</string>
\t<key>PayloadUUID</key>
\t<string>${rootUuid}</string>
\t<key>PayloadVersion</key>
\t<integer>1</integer>
</dict>
</plist>
`;
}

/**
 * 读取本地应用图标并写出 public/app.mobileconfig 文件。
 */
export function writeStaticMobileConfig(targetUrl) {
  const iconPath = path.join(projectRoot, 'public', 'icons', 'icon-192.png');
  if (!fs.existsSync(iconPath)) {
    throw new Error(`未找到图标文件: ${iconPath}`);
  }
  const iconBuffer = fs.readFileSync(iconPath);
  if (iconBuffer.length === 0 || iconBuffer.length > 1024 * 1024) {
    throw new Error('WebClip 图标文件大小超出限制 (1MB)');
  }
  const xml = buildMobileConfigXml({
    targetUrl,
    iconBase64: iconBuffer.toString('base64'),
  });
  const outPath = path.join(projectRoot, 'public', 'app.mobileconfig');
  fs.writeFileSync(outPath, xml, 'utf8');
  return outPath;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const urlArgIndex = process.argv.indexOf('--url');
  const cliUrl = urlArgIndex >= 0 ? process.argv[urlArgIndex + 1] : '';
  const targetUrl =
    cliUrl ||
    process.env.WEBCLIP_URL ||
    process.env.VITE_WEBCLIP_URL ||
    'https://live.example.com/?source=webclip';
  const written = writeStaticMobileConfig(targetUrl);
  console.log(`已生成 iOS WebClip 描述文件: ${written} -> ${targetUrl}`);
}
