import React from "react";
import {
  AbsoluteFill,
  Img,
  staticFile,
  useRemotionEnvironment,
} from "remotion";

/**
 * 所有礼物特效的根容器。
 *
 * 导出的视频必须是透明底，但在透明底上很难判断特效叠到直播画面后的观感，
 * 所以仅在 Studio 预览时垫一张直播间截图；任何渲染（命令行或 Studio 里点 Render）
 * 都不会带上这张底图。
 */
export const Stage: React.FC<{
  readonly children: React.ReactNode;
  /** Studio 预览用的底图：暗场或亮场，用来检查特效在两种直播画面上的表现 */
  readonly backdrop?: "dark" | "bright";
}> = ({ children, backdrop = "dark" }) => {
  const env = useRemotionEnvironment();
  const preview =
    env.isStudio && !env.isRendering && !env.isClientSideRendering;
  return (
    <AbsoluteFill>
      {preview ? (
        <Img
          src={staticFile(`preview/${backdrop}.jpg`)}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : null}
      {children}
    </AbsoluteFill>
  );
};
