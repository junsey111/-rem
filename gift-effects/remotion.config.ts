/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
// 礼物特效必须带透明通道：帧按 PNG 渲染，Studio 里点 Render 默认导出带 Alpha 的 WebM。
// App 实际使用的左右拼接 Alpha MP4 由 scripts/export.mjs 生成。
Config.setVideoImageFormat("png");
Config.setPixelFormat("yuva420p");
Config.setCodec("vp9");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
// @remotion/effects 的扫光、色散等效果走 WebGL，渲染时需要启用 ANGLE。
Config.setChromiumOpenGlRenderer("angle");
