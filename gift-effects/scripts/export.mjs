// 导出 App / H5 用的礼物特效视频（默认输出 YYEVA 左彩右灰 Alpha MP4，支持可选透明 WebM）。
//
//   node scripts/export.mjs Rocket
//   node scripts/export.mjs Rocket,Castle,Crown
//   node scripts/export.mjs --all
//   node scripts/export.mjs Rocket --webm
//
// 输出：out/mp4/<Id>.mp4 与 out/mp4/manifest.json（含 effect_video_mode="3" 与 MD5 校验）。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const exportAll = args.includes("--all");
const withWebm = args.includes("--webm");
const keepFrames = args.includes("--keep-frames");
const skipManifest = args.includes("--no-manifest");
const manifestOnly = args.includes("--manifest-only");
const crfFlag = args.find((a) => a.startsWith("--crf="));
const crf = crfFlag ? Number(crfFlag.slice(6)) : 20;

// 直接从 src/Root.tsx 提取全部已注册的 <Composition id="..." />，避免手动维护两份清单
const rootSource = readFileSync(path.join(root, "src", "Root.tsx"), "utf8");
const compMatches = [
  ...rootSource.matchAll(
    /<Composition\b[^>]*\bid="([^"]+)"[^>]*\bdurationInFrames=\{(\d+)\}/g,
  ),
];
const allIds = compMatches.map((m) => m[1]);
const durationMap = Object.fromEntries(
  compMatches.map((m) => [m[1], Number(m[2])]),
);

const rawTarget = args.find((a) => !a.startsWith("--"));
const targets = exportAll || manifestOnly
  ? allIds
  : rawTarget
    ? rawTarget.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

if (targets.length === 0) {
  console.error(
    `用法: node scripts/export.mjs <合成 id[,id2...]> | --all [--webm] [--crf=20]\n可用合成(${allIds.length}): ${allIds.join(", ")}`,
  );
  process.exit(1);
}

for (const id of targets) {
  if (!allIds.includes(id)) {
    console.error(`未在 src/Root.tsx 找到合成: ${id}`);
    process.exit(1);
  }
}

const fileMd5 = (filePath) =>
  new Promise((resolve, reject) => {
    const hash = createHash("md5");
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });

const mp4Dir = path.join(root, "out", "mp4");
mkdirSync(mp4Dir, { recursive: true });
const manifestPath = path.join(mp4Dir, "manifest.json");

if (manifestOnly) {
  const manifest = {};
  for (const id of allIds) {
    const mp4File = path.join(mp4Dir, `${id}.mp4`);
    if (!existsSync(mp4File)) continue;
    manifest[id] = {
      id,
      file: `${id}.mp4`,
      effectType: "yyeva",
      effectVideoMode: "3",
      width: 1440,
      height: 1440,
      fps: 30,
      frames: durationMap[id] || 0,
      bytes: statSync(mp4File).size,
      md5: await fileMd5(mp4File),
    };
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`已汇总 manifest.json（${Object.keys(manifest).length} 个 MP4）`);
  process.exit(0);
}

const manifest =
  !skipManifest && existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf8"))
    : {};

for (const id of targets) {
  const framesDir = path.join(root, "out", "export-frames", id);
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });

  console.log(`\n[1/2] 渲染透明 RGBA 帧序列: ${id}`);
  execFileSync(
    "npx",
    [
      "remotion",
      "render",
      id,
      path.relative(root, framesDir),
      "--sequence",
      "--image-format=png",
      "--pixel-format=rgba",
      "--log=error",
    ],
    { cwd: root, stdio: "inherit", shell: true },
  );

  // 统一重命名为连续 5 位序号，规避 Remotion 随帧数变化的零填充位数差异
  const pngs = readdirSync(framesDir)
    .filter((f) => f.endsWith(".png"))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (pngs.length === 0) {
    throw new Error(`${id} 未生成任何 PNG 帧`);
  }
  pngs.forEach((file, idx) => {
    const nextName = `${String(idx).padStart(5, "0")}.png`;
    if (file !== nextName) {
      renameSync(path.join(framesDir, file), path.join(framesDir, nextName));
    }
  });

  // 左彩右灰（YYEVA EvaConstant.VIDEO_MODE_SPLIT_HORIZONTAL_REVERSE = 3）：
  // 左侧将透明前景合成到纯黑底保留发丝与辉光平滑过渡，右侧提取灰度 Alpha 通道。
  const mp4File = path.join(mp4Dir, `${id}.mp4`);
  console.log(`[2/2] 打包 YYEVA 左彩右灰 MP4: ${path.relative(root, mp4File)}`);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-framerate",
      "30",
      "-i",
      path.join(framesDir, "%05d.png"),
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=720x1440:r=30",
      "-filter_complex",
      "[0:v]format=rgba,split=2[fg][alphaSrc];[1:v][fg]overlay=shortest=1:format=rgb,format=rgb24[left];[alphaSrc]alphaextract,format=rgb24[right];[left][right]hstack=inputs=2,format=yuv420p[out]",
      "-map",
      "[out]",
      "-c:v",
      "libx264",
      "-profile:v",
      "main",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      String(crf),
      "-movflags",
      "+faststart",
      "-an",
      mp4File,
    ],
    { cwd: root, stdio: "inherit" },
  );

  if (withWebm) {
    const webmDir = path.join(root, "out", "webm");
    mkdirSync(webmDir, { recursive: true });
    const webmFile = path.join(webmDir, `${id}.webm`);
    console.log(`[附加] 导出透明 WebM: ${path.relative(root, webmFile)}`);
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-framerate",
        "30",
        "-i",
        path.join(framesDir, "%05d.png"),
        "-c:v",
        "libvpx-vp9",
        "-pix_fmt",
        "yuva420p",
        "-b:v",
        "0",
        "-crf",
        "28",
        "-an",
        webmFile,
      ],
      { cwd: root, stdio: "inherit" },
    );
  }

  if (!keepFrames) {
    rmSync(framesDir, { recursive: true, force: true });
  }

  const md5 = await fileMd5(mp4File);
  const bytes = statSync(mp4File).size;
  if (!skipManifest) {
    manifest[id] = {
      id,
      file: `${id}.mp4`,
      effectType: "yyeva",
      effectVideoMode: "3",
      width: 1440,
      height: 1440,
      fps: 30,
      frames: pngs.length,
      bytes,
      md5,
    };
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  console.log(
    `完成 ${id}.mp4 (${(bytes / 1024 / 1024).toFixed(2)} MB, ${pngs.length} 帧, md5=${md5})`,
  );
}
