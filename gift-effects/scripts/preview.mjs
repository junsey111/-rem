// 快速检查特效观感：渲染指定帧 → 叠到直播间截图上 → 拼成一张对照图。
//
//   node scripts/preview.mjs Rocket 6,18,30,60,100
//   node scripts/preview.mjs Rocket 6,18,30 --bg=bright --cols=3
//
// 输出：out/sheets/<Id>-<bg>.jpg
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [id, frameList, ...flags] = process.argv.slice(2);
if (!id || !frameList) {
  console.error("用法: node scripts/preview.mjs <合成 id> <帧号,帧号,...> [--bg=dark|bright|both] [--cols=5]");
  process.exit(1);
}
const flag = (name, fallback) => {
  const hit = flags.find((f) => f.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const bg = flag("bg", "both");
const cols = Number(flag("cols", "5"));
// --crop=x:y:w:h 只看画面的一部分（原始 720×1440 坐标），用于放大检查细节
const crop = flag("crop", "0:0:720:1440").split(":").map(Number);
const [cropX, cropY, cropW, cropH] = crop;
const tileW = Number(flag("tile", "360"));
const tileH = Math.round((tileW * cropH) / cropW);
const cropFilter = `crop=${cropW}:${cropH}:${cropX}:${cropY}`;

const framesDir = path.join(root, "out", "frames", id);
rmSync(framesDir, { recursive: true, force: true });
execFileSync(
  "npx",
  [
    "remotion",
    "render",
    id,
    path.relative(root, framesDir),
    `--frames=${frameList}`,
    "--image-format=png",
    "--is-production=false",
    "--log=error",
  ],
  { cwd: root, stdio: "inherit", shell: true },
);

const files = readdirSync(framesDir)
  .filter((f) => f.endsWith(".png"))
  .sort();
if (files.length === 0) {
  console.error("没有渲染出任何帧");
  process.exit(1);
}

const sheetsDir = path.join(root, "out", "sheets");
mkdirSync(sheetsDir, { recursive: true });
const font = "C\\:/Windows/Fonts/arialbd.ttf";

const build = (backdrop) => {
  const backdropFile = path.join(root, "public", "preview", `${backdrop}.jpg`);
  if (!existsSync(backdropFile)) throw new Error(`缺少底图 ${backdropFile}`);
  const args = ["-y", "-loglevel", "error", "-i", backdropFile];
  for (const f of files) args.push("-i", path.join(framesDir, f));
  const parts = [];
  const tiles = [];
  files.forEach((f, i) => {
    const label = f.replace(/\D+/g, "").replace(/^0+(?=\d)/, "");
    parts.push(
      `[0:v]scale=720:1440,${cropFilter},scale=${tileW}:${tileH}[bg${i}]`,
      `[${i + 1}:v]${cropFilter},scale=${tileW}:${tileH}:flags=lanczos[fx${i}]`,
      `[bg${i}][fx${i}]overlay=format=auto,drawtext=fontfile='${font}':text='${label}':x=10:y=10:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=6[t${i}]`,
    );
    tiles.push(`[t${i}]`);
  });
  const rows = Math.ceil(files.length / cols);
  const layout = files
    .map((_, i) => `${(i % cols) * tileW}_${Math.floor(i / cols) * tileH}`)
    .join("|");
  if (files.length === 1) {
    parts.push(`${tiles[0]}null[out]`);
  } else {
    parts.push(
      `${tiles.join("")}xstack=inputs=${files.length}:layout=${layout}:fill=black[out]`,
    );
  }
  const out = path.join(sheetsDir, `${id}-${backdrop}${flag("tag", "")}.jpg`);
  args.push(
    "-filter_complex",
    parts.join(";"),
    "-map",
    "[out]",
    "-frames:v",
    "1",
    "-q:v",
    "3",
    out,
  );
  execFileSync("ffmpeg", args, { cwd: root, stdio: "inherit" });
  console.log(`${path.relative(root, out)}  (${cols}×${rows} 格, 每格 ${tileW}×${tileH})`);
};

if (bg === "both" || bg === "dark") build("dark");
if (bg === "both" || bg === "bright") build("bright");
