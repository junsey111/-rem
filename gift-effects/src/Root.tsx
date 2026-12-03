import React from "react";
import { Composition } from "remotion";
import { Airplane } from "./gifts/Airplane";
import { Bouquet } from "./gifts/Bouquet";
import { Cake } from "./gifts/Cake";
import { Castle } from "./gifts/Castle";
import { Cloud } from "./gifts/Cloud";
import { Coffee } from "./gifts/Coffee";
import { Crown } from "./gifts/Crown";
import { Donut } from "./gifts/Donut";
import { Drum } from "./gifts/Drum";
import { FireworkGift } from "./gifts/Firework";
import { Gem } from "./gifts/Gem";
import { GG } from "./gifts/GG";
import { Heart } from "./gifts/Heart";
import { Lion } from "./gifts/Lion";
import { Panda } from "./gifts/Panda";
import { Perfume } from "./gifts/Perfume";
import { Ring } from "./gifts/Ring";
import { Rocket } from "./gifts/Rocket";
import { Rose } from "./gifts/Rose";

/*
 * 每个礼物一个合成，统一 720×1440 @30fps、透明底。
 * 合成 id 即导出文件名的来源，改名时记得同步 scripts/export.mjs 和两端的映射表。
 */
export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Rocket" component={Rocket} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Airplane" component={Airplane} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Castle" component={Castle} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Crown" component={Crown} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Gem" component={Gem} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Lion" component={Lion} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Firework" component={FireworkGift} durationInFrames={120} fps={30} width={720} height={1440} />
      <Composition id="Drum" component={Drum} durationInFrames={105} fps={30} width={720} height={1440} />
      <Composition id="Ring" component={Ring} durationInFrames={110} fps={30} width={720} height={1440} />
      <Composition id="Cake" component={Cake} durationInFrames={110} fps={30} width={720} height={1440} />
      <Composition id="Bouquet" component={Bouquet} durationInFrames={110} fps={30} width={720} height={1440} />
      <Composition id="Rose" component={Rose} durationInFrames={96} fps={30} width={720} height={1440} />
      <Composition id="Heart" component={Heart} durationInFrames={96} fps={30} width={720} height={1440} />
      <Composition id="Panda" component={Panda} durationInFrames={96} fps={30} width={720} height={1440} />
      <Composition id="Perfume" component={Perfume} durationInFrames={100} fps={30} width={720} height={1440} />
      <Composition id="Coffee" component={Coffee} durationInFrames={96} fps={30} width={720} height={1440} />
      <Composition id="Donut" component={Donut} durationInFrames={96} fps={30} width={720} height={1440} />
      <Composition id="Cloud" component={Cloud} durationInFrames={100} fps={30} width={720} height={1440} />
      <Composition id="GG" component={GG} durationInFrames={96} fps={30} width={720} height={1440} />
    </>
  );
};
