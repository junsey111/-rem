package cn.liveroom.app

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** 主礼物舞台纵向中心比例（置于主播信息栏下方、舞台铭牌与横幅之上，杜绝任何文字重叠）。 */
internal const val STAGE_CENTER_Y_FRAC = 0.305f

/** 各礼物专属抖音风格全屏动效编排类型。 */
internal enum class GiftChoreography {
    ROCKET_LAUNCH,
    LOVE_JET,
    DREAM_CASTLE,
    ROYAL_CROWN,
    OCEAN_HEART,
    GOLDEN_LION_ROAR,
    GALA_FIREWORKS,
    BATTLE_DRUM_BEAT,
    DIAMOND_PROPOSAL,
    BIRTHDAY_PARTY,
    PEACH_BLOSSOM_WHIRL,
    ROSE_PETAL_STORM,
    PANDA_BOUNCE,
    HEART_BUBBLE_POP,
    PERFUME_MIST,
    AROMA_COFFEE,
    SWEET_DONUT,
    RAINBOW_CLOUD,
    CYBER_GG_NEON,
}

/** 礼物粒子外观类型：涵盖花瓣、桃花、竹叶、泡泡、晶钻、糖针、电弧与经典彩带。 */
internal enum class GiftParticleKind {
    STAR,
    HEART,
    CONFETTI,
    ORB,
    ROSE_PETAL,
    BLOSSOM,
    BAMBOO_LEAF,
    SPRINKLE,
    BUBBLE,
    DIAMOND_SHARD,
    SPARK_STREAK,
}

/** 单份礼物完整视觉主题方案。 */
internal data class GiftThemeSpec(
    val choreography: GiftChoreography,
    val primary: Color,
    val secondary: Color,
    val accent: Color,
    val glow: Color,
    val badgeLabel: String,
    val durationMs: Int,
    val particleCount: Int,
    val particleKinds: List<GiftParticleKind>,
    val artworkSizeDp: Int,
)

/** 中心礼物本体在特定编排下的逐帧位姿参数。 */
internal data class StageArtworkPose(
    val offsetXWidthRatio: Float = 0f,
    val offsetYDp: Float = 0f,
    val scaleX: Float = 1f,
    val scaleY: Float = 1f,
    val rotationDeg: Float = 0f,
    val alpha: Float = 1f,
    val showPedestal: Boolean = true,
)

/** 全屏抖动偏移（用于火箭点火、雄狮咆哮、战鼓重锤、烟花齐射）。 */
internal data class ScreenShakeOffset(val xDp: Float, val yDp: Float)

/** 全屏粒子轨迹配置。 */
internal data class GiftParticleSpec(
    val startXFrac: Float,
    val startYFrac: Float,
    val angleRad: Float,
    val speedFactor: Float,
    val gravityFactor: Float,
    val swayFreq: Float,
    val swayAmp: Float,
    val sizeDp: Float,
    val spinSpeed: Float,
    val delayFraction: Float,
    val color: Color,
    val kind: GiftParticleKind,
    val isRainMode: Boolean,
    val isSpiralMode: Boolean,
)

/** 返回对应 Remotion 导出的 YYEVA 透明 MP4 资源文件名与时长（毫秒），与 gift-effects/src/Root.tsx 严格一致。 */
internal fun bundledYyevaAssetSpec(choreography: GiftChoreography): Pair<String, Int> = when (choreography) {
    GiftChoreography.ROCKET_LAUNCH -> "Rocket.mp4" to 4000
    GiftChoreography.LOVE_JET -> "Airplane.mp4" to 4000
    GiftChoreography.DREAM_CASTLE -> "Castle.mp4" to 4000
    GiftChoreography.ROYAL_CROWN -> "Crown.mp4" to 4000
    GiftChoreography.OCEAN_HEART -> "Gem.mp4" to 4000
    GiftChoreography.GOLDEN_LION_ROAR -> "Lion.mp4" to 4000
    GiftChoreography.GALA_FIREWORKS -> "Firework.mp4" to 4000
    GiftChoreography.BATTLE_DRUM_BEAT -> "Drum.mp4" to 3500
    GiftChoreography.DIAMOND_PROPOSAL -> "Ring.mp4" to 3667
    GiftChoreography.BIRTHDAY_PARTY -> "Cake.mp4" to 3667
    GiftChoreography.PEACH_BLOSSOM_WHIRL -> "Bouquet.mp4" to 3667
    GiftChoreography.ROSE_PETAL_STORM -> "Rose.mp4" to 3200
    GiftChoreography.HEART_BUBBLE_POP -> "Heart.mp4" to 3200
    GiftChoreography.PANDA_BOUNCE -> "Panda.mp4" to 3200
    GiftChoreography.PERFUME_MIST -> "Perfume.mp4" to 3333
    GiftChoreography.AROMA_COFFEE -> "Coffee.mp4" to 3200
    GiftChoreography.SWEET_DONUT -> "Donut.mp4" to 3200
    GiftChoreography.RAINBOW_CLOUD -> "Cloud.mp4" to 3333
    GiftChoreography.CYBER_GG_NEON -> "GG.mp4" to 3200
}

/** 根据礼物 ID 与名称匹配专属抖音风舞台动效方案（越具象的关键词优先级越高）。 */
internal fun resolveGiftChoreography(gift: Gift): GiftThemeSpec {
    val id = gift.id.trim().lowercase()
    val name = gift.name.trim().lowercase()
    val key = "$id $name"
    val tokens = key.split(' ', '-', '_')
    val choreo = when {
        id == "rocket" || "rocket" in key || "火箭" in key -> GiftChoreography.ROCKET_LAUNCH
        id == "airplane" || "airplane" in key || "告白" in key || "飞机" in key -> GiftChoreography.LOVE_JET
        id == "castle" || "castle" in key || "城堡" in key -> GiftChoreography.DREAM_CASTLE
        id == "crown" || "crown" in key || "皇冠" in key -> GiftChoreography.ROYAL_CROWN
        id == "gem" || "gem" in key || "海洋" in key || "钻石" in key -> GiftChoreography.OCEAN_HEART
        id == "lion" || "lion" in key || "狮" in key -> GiftChoreography.GOLDEN_LION_ROAR
        id == "firework" || "firework" in key || "烟火" in key || "烟花" in key -> GiftChoreography.GALA_FIREWORKS
        id == "drum" || "drum" in key || "鼓" in key -> GiftChoreography.BATTLE_DRUM_BEAT
        id == "ring" || "ring" in key || "钻戒" in key || "戒指" in key -> GiftChoreography.DIAMOND_PROPOSAL
        id == "cake" || "cake" in key || "生日" in key || "派对" in key -> GiftChoreography.BIRTHDAY_PARTY
        id == "bouquet" || "bouquet" in key || "桃花" in key || "花束" in key -> GiftChoreography.PEACH_BLOSSOM_WHIRL
        id == "panda" || "panda" in key || "熊猫" in key -> GiftChoreography.PANDA_BOUNCE
        id == "perfume" || "perfume" in key || "香水" in key -> GiftChoreography.PERFUME_MIST
        id == "coffee" || "coffee" in key || "咖啡" in key -> GiftChoreography.AROMA_COFFEE
        id == "donut" || "donut" in key || "甜甜圈" in key -> GiftChoreography.SWEET_DONUT
        id == "cloud" || "cloud" in key || "云" in key -> GiftChoreography.RAINBOW_CLOUD
        id == "rose" || "rose" in key || "flower" in key || "玫瑰" in key || "鲜花" in key -> GiftChoreography.ROSE_PETAL_STORM
        id == "heart" || "heart" in key || "爱心" in key || "心动" in key -> GiftChoreography.HEART_BUBBLE_POP
        id == "gg" || tokens.any { it == "gg" } || "star" in key || "星星" in key -> GiftChoreography.CYBER_GG_NEON
        gift.coinPrice >= 1000 -> GiftChoreography.GALA_FIREWORKS
        gift.category == "heart" -> GiftChoreography.PEACH_BLOSSOM_WHIRL
        else -> GiftChoreography.CYBER_GG_NEON
    }
    return themeForChoreography(choreo, gift.coinPrice)
}

private fun themeForChoreography(choreo: GiftChoreography, coinPrice: Int): GiftThemeSpec = when (choreo) {
    GiftChoreography.ROCKET_LAUNCH -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF5722),
        secondary = Color(0xFF00E5FF),
        accent = Color(0xFFFFD740),
        glow = Color(0xFFFF1744),
        badgeLabel = "✦ 超级火箭 · 撕裂长空 ✦",
        durationMs = 3700,
        particleCount = 96,
        particleKinds = listOf(GiftParticleKind.SPARK_STREAK, GiftParticleKind.STAR, GiftParticleKind.HEART, GiftParticleKind.ORB),
        artworkSizeDp = 190,
    )
    GiftChoreography.LOVE_JET -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF2E93),
        secondary = Color(0xFF40E0FF),
        accent = Color(0xFFFFE082),
        glow = Color(0xFFFF6EC7),
        badgeLabel = "✦ 浪漫专机 · 全屏告白 ✦",
        durationMs = 3600,
        particleCount = 86,
        particleKinds = listOf(GiftParticleKind.HEART, GiftParticleKind.ROSE_PETAL, GiftParticleKind.STAR, GiftParticleKind.CONFETTI),
        artworkSizeDp = 186,
    )
    GiftChoreography.DREAM_CASTLE -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFFD740),
        secondary = Color(0xFFB388FF),
        accent = Color(0xFF64FFDA),
        glow = Color(0xFFFF4081),
        badgeLabel = "✦ 梦幻城堡 · 极光降临 ✦",
        durationMs = 3900,
        particleCount = 116,
        particleKinds = listOf(GiftParticleKind.DIAMOND_SHARD, GiftParticleKind.STAR, GiftParticleKind.SPARK_STREAK, GiftParticleKind.ORB),
        artworkSizeDp = 190,
    )
    GiftChoreography.ROYAL_CROWN -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFFD700),
        secondary = Color(0xFFFF8F00),
        accent = Color(0xFFFFFFFF),
        glow = Color(0xFFFF1744),
        badgeLabel = "✦ 至尊皇冠 · 黄金加冕 ✦",
        durationMs = 3750,
        particleCount = 110,
        particleKinds = listOf(GiftParticleKind.DIAMOND_SHARD, GiftParticleKind.STAR, GiftParticleKind.SPARK_STREAK),
        artworkSizeDp = 186,
    )
    GiftChoreography.OCEAN_HEART -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFF00E5FF),
        secondary = Color(0xFF2979FF),
        accent = Color(0xFFE0F7FA),
        glow = Color(0xFF1DE9B6),
        badgeLabel = "✦ 海洋之心 · 深海幻境 ✦",
        durationMs = 3900,
        particleCount = 116,
        particleKinds = listOf(GiftParticleKind.BUBBLE, GiftParticleKind.DIAMOND_SHARD, GiftParticleKind.STAR, GiftParticleKind.ORB),
        artworkSizeDp = 188,
    )
    GiftChoreography.GOLDEN_LION_ROAR -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFFC400),
        secondary = Color(0xFFFF3D00),
        accent = Color(0xFFFFEA00),
        glow = Color(0xFFD50000),
        badgeLabel = "✦ 黄金雄狮 · 霸气咆哮 ✦",
        durationMs = 3700,
        particleCount = 112,
        particleKinds = listOf(GiftParticleKind.SPARK_STREAK, GiftParticleKind.STAR, GiftParticleKind.ORB),
        artworkSizeDp = 184,
    )
    GiftChoreography.GALA_FIREWORKS -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFFD740),
        secondary = Color(0xFFFF4081),
        accent = Color(0xFF00E5FF),
        glow = Color(0xFFE040FB),
        badgeLabel = "✦ 星光烟火 · 盛世绽放 ✦",
        durationMs = 3700,
        particleCount = 114,
        particleKinds = listOf(GiftParticleKind.SPARK_STREAK, GiftParticleKind.STAR, GiftParticleKind.CONFETTI, GiftParticleKind.ORB),
        artworkSizeDp = 176,
    )
    GiftChoreography.BATTLE_DRUM_BEAT -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF1744),
        secondary = Color(0xFFFFD740),
        accent = Color(0xFF00E5FF),
        glow = Color(0xFFD500F9),
        badgeLabel = "✦ 战鼓雷鸣 · 全场震颤 ✦",
        durationMs = 3450,
        particleCount = 96,
        particleKinds = listOf(GiftParticleKind.SPARK_STREAK, GiftParticleKind.STAR, GiftParticleKind.CONFETTI),
        artworkSizeDp = 180,
    )
    GiftChoreography.DIAMOND_PROPOSAL -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF80AB),
        secondary = Color(0xFF80D8FF),
        accent = Color(0xFFFFE57F),
        glow = Color(0xFFEA80FC),
        badgeLabel = "✦ 璀璨钻戒 · 永恒闪耀 ✦",
        durationMs = 3650,
        particleCount = 108,
        particleKinds = listOf(GiftParticleKind.DIAMOND_SHARD, GiftParticleKind.HEART, GiftParticleKind.STAR),
        artworkSizeDp = 184,
    )
    GiftChoreography.BIRTHDAY_PARTY -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF4081),
        secondary = Color(0xFFFFEA00),
        accent = Color(0xFF00E676),
        glow = Color(0xFF40C4FF),
        badgeLabel = "✦ 生日派对 · 礼炮狂欢 ✦",
        durationMs = 3550,
        particleCount = 96,
        particleKinds = listOf(GiftParticleKind.CONFETTI, GiftParticleKind.STAR, GiftParticleKind.ORB),
        artworkSizeDp = 192,
    )
    GiftChoreography.PEACH_BLOSSOM_WHIRL -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF80AB),
        secondary = Color(0xFFFF6E40),
        accent = Color(0xFFFFD740),
        glow = Color(0xFFFF4081),
        badgeLabel = "✦ 十里桃花 · 好运旋风 ✦",
        durationMs = 3450,
        particleCount = 90,
        particleKinds = listOf(GiftParticleKind.BLOSSOM, GiftParticleKind.ROSE_PETAL, GiftParticleKind.STAR),
        artworkSizeDp = 188,
    )
    GiftChoreography.ROSE_PETAL_STORM -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF1744),
        secondary = Color(0xFFFF5288),
        accent = Color(0xFFFFE082),
        glow = Color(0xFFD50057),
        badgeLabel = "✦ 浪漫玫瑰 · 花瓣雨落 ✦",
        durationMs = 3000,
        particleCount = 74,
        particleKinds = listOf(GiftParticleKind.ROSE_PETAL, GiftParticleKind.HEART, GiftParticleKind.ORB),
        artworkSizeDp = 152,
    )
    GiftChoreography.PANDA_BOUNCE -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFF00E676),
        secondary = Color(0xFFFF69B4),
        accent = Color(0xFFFFE57F),
        glow = Color(0xFF69F0AE),
        badgeLabel = "✦ 爱心熊猫 · 萌力暴击 ✦",
        durationMs = 3050,
        particleCount = 76,
        particleKinds = listOf(GiftParticleKind.BAMBOO_LEAF, GiftParticleKind.HEART, GiftParticleKind.STAR),
        artworkSizeDp = 158,
    )
    GiftChoreography.HEART_BUBBLE_POP -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF2E8B),
        secondary = Color(0xFFE040FB),
        accent = Color(0xFF64FFDA),
        glow = Color(0xFFFF80AB),
        badgeLabel = "✦ 心动泡泡 · 梦幻漫溢 ✦",
        durationMs = 3000,
        particleCount = 78,
        particleKinds = listOf(GiftParticleKind.BUBBLE, GiftParticleKind.HEART, GiftParticleKind.STAR),
        artworkSizeDp = 154,
    )
    GiftChoreography.PERFUME_MIST -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFCE93D8),
        secondary = Color(0xFFFFAB91),
        accent = Color(0xFFFFF59D),
        glow = Color(0xFFEA80FC),
        badgeLabel = "✦ 梦幻香水 · 星雾萦绕 ✦",
        durationMs = 3150,
        particleCount = 76,
        particleKinds = listOf(GiftParticleKind.ORB, GiftParticleKind.DIAMOND_SHARD, GiftParticleKind.STAR),
        artworkSizeDp = 166,
    )
    GiftChoreography.AROMA_COFFEE -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFFB300),
        secondary = Color(0xFFFF7043),
        accent = Color(0xFFFFF3E0),
        glow = Color(0xFFFF8A80),
        badgeLabel = "✦ 醇香咖啡 · 暖心拉花 ✦",
        durationMs = 2900,
        particleCount = 66,
        particleKinds = listOf(GiftParticleKind.HEART, GiftParticleKind.ORB, GiftParticleKind.STAR),
        artworkSizeDp = 154,
    )
    GiftChoreography.SWEET_DONUT -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFFFF4081),
        secondary = Color(0xFF00E5FF),
        accent = Color(0xFFFFEA00),
        glow = Color(0xFFAA00FF),
        badgeLabel = "✦ 甜蜜糖霜 · 彩虹旋风 ✦",
        durationMs = 2950,
        particleCount = 78,
        particleKinds = listOf(GiftParticleKind.SPRINKLE, GiftParticleKind.CONFETTI, GiftParticleKind.STAR),
        artworkSizeDp = 154,
    )
    GiftChoreography.RAINBOW_CLOUD -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFF40C4FF),
        secondary = Color(0xFFFF80AB),
        accent = Color(0xFFFFD740),
        glow = Color(0xFFB388FF),
        badgeLabel = "✦ 七彩祥云 · 星雨奇缘 ✦",
        durationMs = 3050,
        particleCount = 74,
        particleKinds = listOf(GiftParticleKind.STAR, GiftParticleKind.BUBBLE, GiftParticleKind.ORB),
        artworkSizeDp = 160,
    )
    GiftChoreography.CYBER_GG_NEON -> GiftThemeSpec(
        choreography = choreo,
        primary = Color(0xFF00F5D4),
        secondary = Color(0xFFFF007F),
        accent = Color(0xFFFFEE32),
        glow = Color(0xFF9D4EDD),
        badgeLabel = "✦ 高能霓虹 · 闪电暴击 ✦",
        durationMs = if (coinPrice >= 1000) 3400 else 2900,
        particleCount = 78,
        particleKinds = listOf(GiftParticleKind.SPARK_STREAK, GiftParticleKind.CONFETTI, GiftParticleKind.STAR),
        artworkSizeDp = if (coinPrice >= 1000) 182 else 154,
    )
}

/** 根据礼物主题生成专属粒子分布参数（支持全屏飘落、螺旋旋风、中心喷发三种运动模式）。 */
internal fun buildThemedGiftParticles(seed: Int, theme: GiftThemeSpec): List<GiftParticleSpec> {
    val rng = Random(seed * 9973 + 17)
    val paletteColors = listOf(theme.primary, theme.secondary, theme.accent, theme.glow, Color.White)
    val rainChoreos = setOf(
        GiftChoreography.ROSE_PETAL_STORM,
        GiftChoreography.HEART_BUBBLE_POP,
        GiftChoreography.RAINBOW_CLOUD,
        GiftChoreography.OCEAN_HEART,
        GiftChoreography.ROYAL_CROWN,
    )
    val spiralChoreos = setOf(
        GiftChoreography.PEACH_BLOSSOM_WHIRL,
        GiftChoreography.SWEET_DONUT,
        GiftChoreography.DIAMOND_PROPOSAL,
        GiftChoreography.PERFUME_MIST,
    )
    val isRainTheme = theme.choreography in rainChoreos
    val isSpiralTheme = theme.choreography in spiralChoreos

    return List(theme.particleCount) { idx ->
        val kind = theme.particleKinds[idx % theme.particleKinds.size]
        val useRain = isRainTheme && (idx % 4 != 0)
        val useSpiral = isSpiralTheme && (idx % 2 == 0)
        val wave2 = idx >= theme.particleCount * 2 / 3
        val isRisingBubble = (theme.choreography == GiftChoreography.HEART_BUBBLE_POP ||
            theme.choreography == GiftChoreography.OCEAN_HEART) && useRain
        val baseAngle = when {
            theme.choreography == GiftChoreography.ROCKET_LAUNCH -> {
                if (idx % 2 == 0) (-PI * 0.5 + (rng.nextFloat() - 0.5f) * 1.1).toFloat()
                else (idx.toFloat() / theme.particleCount * 2f * PI).toFloat()
            }
            theme.choreography == GiftChoreography.BIRTHDAY_PARTY -> {
                // 从左下角与右下角礼炮双侧斜上方喷射
                if (idx % 2 == 0) (-PI * 0.34 + (rng.nextFloat() - 0.5f) * 0.45).toFloat()
                else (-PI * 0.66 + (rng.nextFloat() - 0.5f) * 0.45).toFloat()
            }
            wave2 -> (-PI * 0.85 + rng.nextFloat() * PI * 0.70).toFloat()
            else -> (idx.toFloat() / (theme.particleCount * 2f / 3f) * 2f * PI + (rng.nextFloat() - 0.5f) * 0.35f).toFloat()
        }
        val startX = when {
            theme.choreography == GiftChoreography.BIRTHDAY_PARTY && !useRain ->
                if (idx % 2 == 0) 0.06f else 0.94f
            useRain -> 0.04f + rng.nextFloat() * 0.92f
            else -> 0.5f
        }
        val preSeed = idx % 2 == 0
        val startY = when {
            theme.choreography == GiftChoreography.BIRTHDAY_PARTY -> 0.88f
            isRisingBubble -> if (preSeed) 0.72f + rng.nextFloat() * 0.25f else 0.96f
            useRain -> if (preSeed) 0.02f + rng.nextFloat() * 0.58f else -0.02f - rng.nextFloat() * 0.22f
            else -> STAGE_CENTER_Y_FRAC
        }
        GiftParticleSpec(
            startXFrac = startX,
            startYFrac = startY,
            angleRad = baseAngle,
            speedFactor = if (theme.choreography == GiftChoreography.BIRTHDAY_PARTY) 0.90f + rng.nextFloat() * 0.90f
            else if (wave2) 0.62f + rng.nextFloat() * 0.86f else 0.45f + rng.nextFloat() * 0.96f,
            gravityFactor = if (useRain) 0.35f + rng.nextFloat() * 0.35f
            else if (wave2) 0.40f + rng.nextFloat() * 0.42f else 0.14f + rng.nextFloat() * 0.34f,
            swayFreq = 2.0f + rng.nextFloat() * 4.0f,
            swayAmp = 14f + rng.nextFloat() * 28f,
            sizeDp = 10.5f + rng.nextFloat() * 14.5f,
            spinSpeed = (rng.nextFloat() - 0.5f) * 12f,
            delayFraction = if (useRain && preSeed) rng.nextFloat() * 0.08f
            else if (useRain) rng.nextFloat() * 0.22f
            else if (wave2) 0.10f + rng.nextFloat() * 0.14f else rng.nextFloat() * 0.07f,
            color = paletteColors[idx % paletteColors.size],
            kind = kind,
            isRainMode = useRain,
            isSpiralMode = useSpiral,
        )
    }
}

/** 计算当前编排下的中心礼物位姿（让火箭飞天、专机滑翔、熊猫弹跳、战鼓重锤等各自拥有独特轨迹）。 */
internal fun computeStageArtworkPose(
    theme: GiftThemeSpec,
    progress: Float,
    timeSec: Float,
    baseScale: Float,
    masterAlpha: Float,
): StageArtworkPose {
    val p = progress.coerceIn(0f, 1f)
    return when (theme.choreography) {
        GiftChoreography.ROCKET_LAUNCH -> {
            when {
                p < 0.25f -> {
                    val charge = p / 0.25f
                    val rumbleX = sin((timeSec * 64f).toDouble()).toFloat() * 0.012f * charge
                    StageArtworkPose(
                        offsetXWidthRatio = -0.04f + rumbleX,
                        offsetYDp = 170f - charge * 16f,
                        scaleX = baseScale * (0.95f + 0.12f * charge),
                        scaleY = baseScale * (0.95f + 0.12f * charge),
                        rotationDeg = -14f + sin((timeSec * 52f).toDouble()).toFloat() * 3f,
                        alpha = masterAlpha,
                        showPedestal = false,
                    )
                }
                p < 0.78f -> {
                    val fly = ((p - 0.25f) / 0.53f).coerceIn(0f, 1f)
                    val accel = fly * fly * (1.4f - 0.4f * fly)
                    StageArtworkPose(
                        offsetXWidthRatio = -0.04f + accel * 0.16f,
                        offsetYDp = 154f - accel * 560f,
                        scaleX = baseScale * (1.06f - 0.18f * fly),
                        scaleY = baseScale * (1.14f - 0.16f * fly),
                        rotationDeg = -10f + accel * 6f,
                        alpha = (masterAlpha * (1f - ((fly - 0.80f) / 0.20f).coerceIn(0f, 1f))).coerceIn(0f, 1f),
                        showPedestal = false,
                    )
                }
                else -> StageArtworkPose(alpha = 0f, showPedestal = false)
            }
        }
        GiftChoreography.LOVE_JET -> {
            // 从左下角俯冲切入中央炫技停顿，再拉升飞向右上角
            val flyAlpha = (masterAlpha * (1f - ((p - 0.86f) / 0.14f).coerceIn(0f, 1f))).coerceIn(0f, 1f)
            val xRatio = when {
                p < 0.35f -> -0.44f + (p / 0.35f) * 0.44f
                p < 0.58f -> ((p - 0.35f) / 0.23f) * 0.06f
                else -> 0.06f + ((p - 0.58f) / 0.42f) * 0.48f
            }
            val yDp = when {
                p < 0.35f -> 195f - (p / 0.35f) * 235f
                p < 0.58f -> -40f + sin(((p - 0.35f) / 0.23f) * PI).toFloat() * 14f
                else -> -40f - ((p - 0.58f) / 0.42f) * 320f
            }
            val bankDeg = when {
                p < 0.35f -> -24f + (p / 0.35f) * 16f
                p < 0.58f -> -8f + sin((timeSec * 7f).toDouble()).toFloat() * 5f
                else -> -8f - ((p - 0.58f) / 0.42f) * 18f
            }
            StageArtworkPose(
                offsetXWidthRatio = xRatio,
                offsetYDp = yDp,
                scaleX = baseScale * (1.05f + 0.12f * sin(p * PI).toFloat()),
                scaleY = baseScale * (1.05f + 0.12f * sin(p * PI).toFloat()),
                rotationDeg = bankDeg,
                alpha = flyAlpha,
                showPedestal = false,
            )
        }
        GiftChoreography.ROYAL_CROWN -> {
            val drop = (p / 0.26f).coerceIn(0f, 1f)
            val easedDrop = 1f - (1f - drop) * (1f - drop) * (1f - drop)
            StageArtworkPose(
                offsetYDp = -230f * (1f - easedDrop) + sin((timeSec * 3.4f).toDouble()).toFloat() * 6f,
                scaleX = baseScale * (0.68f + 0.36f * easedDrop),
                scaleY = baseScale * (0.68f + 0.36f * easedDrop),
                rotationDeg = sin((timeSec * 2.2f).toDouble()).toFloat() * 3.5f,
                alpha = masterAlpha,
                showPedestal = easedDrop > 0.72f,
            )
        }
        GiftChoreography.BATTLE_DRUM_BEAT -> {
            // 对齐四记强鼓点，每次鼓面猛然扩张回弹
            val beatImpulse = drumBeatPulse(p)
            StageArtworkPose(
                offsetYDp = sin((timeSec * 3.5f).toDouble()).toFloat() * 4f - beatImpulse * 10f,
                scaleX = baseScale * (1f + beatImpulse * 0.25f),
                scaleY = baseScale * (1f + beatImpulse * 0.21f),
                rotationDeg = sin((timeSec * 12f).toDouble()).toFloat() * 4f * beatImpulse,
                alpha = masterAlpha,
            )
        }
        GiftChoreography.PANDA_BOUNCE -> {
            val hops = abs(sin((p * 3.5f * PI).toDouble()).toFloat())
            val squash = 1f - hops * 0.14f
            StageArtworkPose(
                offsetYDp = 12f - hops * 54f,
                scaleX = baseScale * (if (hops < 0.2f) 1.16f else 0.94f + (1f - squash) * 0.4f),
                scaleY = baseScale * (if (hops < 0.2f) 0.84f else 1.06f),
                rotationDeg = sin((p * 3.5f * PI).toDouble()).toFloat() * 9f,
                alpha = masterAlpha,
            )
        }
        GiftChoreography.SWEET_DONUT -> {
            val spinPhase = (p / 0.42f).coerceIn(0f, 1f)
            StageArtworkPose(
                offsetYDp = sin((timeSec * 4.8f).toDouble()).toFloat() * 8f,
                scaleX = baseScale * (1f + 0.08f * sin(p * 3f * PI).toFloat()),
                scaleY = baseScale * (1f + 0.08f * sin(p * 3f * PI).toFloat()),
                rotationDeg = 360f * (1f - (1f - spinPhase) * (1f - spinPhase)) + sin((timeSec * 4f).toDouble()).toFloat() * 8f,
                alpha = masterAlpha,
            )
        }
        GiftChoreography.GOLDEN_LION_ROAR -> {
            val roar = lionRoarIntensity(p)
            StageArtworkPose(
                offsetYDp = sin((timeSec * 3.2f).toDouble()).toFloat() * 5f - roar * 16f,
                scaleX = baseScale * (1f + roar * 0.24f),
                scaleY = baseScale * (1f + roar * 0.24f),
                rotationDeg = sin((timeSec * 28f).toDouble()).toFloat() * 4f * roar,
                alpha = masterAlpha,
            )
        }
        GiftChoreography.GALA_FIREWORKS,
        GiftChoreography.ROSE_PETAL_STORM,
        GiftChoreography.HEART_BUBBLE_POP,
        GiftChoreography.OCEAN_HEART,
        GiftChoreography.RAINBOW_CLOUD,
        GiftChoreography.PEACH_BLOSSOM_WHIRL,
        GiftChoreography.PERFUME_MIST -> {
            val sway = sin((timeSec * 3.2f).toDouble()).toFloat()
            StageArtworkPose(
                offsetXWidthRatio = if (theme.choreography == GiftChoreography.RAINBOW_CLOUD) sway * 0.02f else 0f,
                offsetYDp = sway * 9f,
                scaleX = baseScale * (1f + 0.05f * sin((timeSec * 4.5f).toDouble()).toFloat()),
                scaleY = baseScale * (1f + 0.05f * sin((timeSec * 4.5f).toDouble()).toFloat()),
                rotationDeg = sin((timeSec * 2.4f).toDouble()).toFloat() * 5.5f,
                alpha = masterAlpha,
                showPedestal = false,
            )
        }
        else -> {
            StageArtworkPose(
                offsetYDp = sin((timeSec * 3.8f).toDouble()).toFloat() * 7f,
                scaleX = baseScale,
                scaleY = baseScale,
                rotationDeg = sin((timeSec * 2.6f).toDouble()).toFloat() * 4.5f,
                alpha = masterAlpha,
            )
        }
    }
}

/** 计算高爆发礼物全屏微震动幅度，增加抖音级打击与冲击感。 */
internal fun computeScreenShake(theme: GiftThemeSpec, progress: Float, timeSec: Float): ScreenShakeOffset {
    val intensity = when (theme.choreography) {
        GiftChoreography.ROCKET_LAUNCH -> when {
            progress < 0.25f -> (progress / 0.25f) * 6.5f
            progress in 0.74f..0.90f -> (1f - (progress - 0.74f) / 0.16f) * 8f
            else -> 1.5f
        }
        GiftChoreography.GOLDEN_LION_ROAR -> lionRoarIntensity(progress) * 9f
        GiftChoreography.BATTLE_DRUM_BEAT -> drumBeatPulse(progress) * 7.5f
        GiftChoreography.CYBER_GG_NEON -> if (progress < 0.35f) (1f - progress / 0.35f) * 5.5f else 0f
        else -> 0f
    }
    if (intensity <= 0.1f) return ScreenShakeOffset(0f, 0f)
    return ScreenShakeOffset(
        xDp = sin((timeSec * 72f).toDouble()).toFloat() * intensity,
        yDp = cos((timeSec * 61f).toDouble()).toFloat() * intensity * 0.8f,
    )
}

private fun drumBeatPulse(p: Float): Float {
    val beats = floatArrayOf(0.14f, 0.34f, 0.54f, 0.74f)
    var best = 0f
    for (b in beats) {
        val dt = p - b
        if (dt in 0f..0.14f) {
            val impulse = (1f - dt / 0.14f) * (1f - dt / 0.14f)
            if (impulse > best) best = impulse
        }
    }
    return best
}

private fun lionRoarIntensity(p: Float): Float {
    val r1 = if (p in 0.16f..0.40f) sin(((p - 0.16f) / 0.24f) * PI).toFloat() else 0f
    val r2 = if (p in 0.52f..0.76f) sin(((p - 0.52f) / 0.24f) * PI).toFloat() else 0f
    return maxOf(r1, r2 * 0.85f)
}

/** 绘制全屏舞台级背景特效（暗调聚光压底、极光幕布、深海焦散、演唱会探照灯、边缘霓虹框与彩虹桥）。 */
internal fun DrawScope.drawGiftSpecialBackground(
    theme: GiftThemeSpec,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    // 1. 抖音风聚光夜幕压底：轻度压暗直播间背景，令霓虹光效、烟花、花瓣与闪电跃然屏上
    val stageFocus = Offset(size.width * 0.5f, size.height * STAGE_CENTER_Y_FRAC)
    drawRect(
        brush = Brush.radialGradient(
            colors = listOf(
                Color(0xFF0B041B).copy(alpha = 0.34f * masterAlpha),
                Color(0xFF04010D).copy(alpha = 0.54f * masterAlpha),
            ),
            center = stageFocus,
            radius = size.maxDimension * 0.72f,
        ),
    )

    // 2. 全屏四边霓虹呼吸氛围光框，让任何礼物一触发就点亮全屏
    val edgeWidth = size.minDimension * 0.10f
    val edgePulse = (0.58f + 0.42f * sin((t * 6.5f).toDouble()).toFloat()) * masterAlpha
    drawRect(
        brush = Brush.verticalGradient(
            listOf(theme.primary.copy(alpha = 0.36f * edgePulse), Color.Transparent),
            startY = 0f,
            endY = size.height * 0.28f,
        ),
    )
    drawRect(
        brush = Brush.verticalGradient(
            listOf(Color.Transparent, theme.secondary.copy(alpha = 0.34f * edgePulse)),
            startY = size.height * 0.70f,
            endY = size.height,
        ),
    )
    drawRect(
        brush = Brush.horizontalGradient(
            listOf(theme.accent.copy(alpha = 0.28f * edgePulse), Color.Transparent),
            startX = 0f,
            endX = edgeWidth * 1.6f,
        ),
    )
    drawRect(
        brush = Brush.horizontalGradient(
            listOf(Color.Transparent, theme.glow.copy(alpha = 0.28f * edgePulse)),
            startX = size.width - edgeWidth * 1.6f,
            endX = size.width,
        ),
    )

    // 3. 分礼物专属大型环境幕布
    when (theme.choreography) {
        GiftChoreography.DREAM_CASTLE -> {
            drawAuroraCurtains(theme, t, masterAlpha)
            drawStageSearchlights(theme.accent, theme.primary, t, masterAlpha, count = 6)
        }
        GiftChoreography.ROYAL_CROWN -> {
            drawStageSearchlights(theme.primary, Color.White, t, masterAlpha, count = 4)
            drawGoldenLiquidRain(theme.primary, t, masterAlpha)
        }
        GiftChoreography.OCEAN_HEART -> {
            drawOceanCausticBeams(theme, t, masterAlpha)
        }
        GiftChoreography.RAINBOW_CLOUD -> {
            drawRainbowArch(t, masterAlpha)
        }
        GiftChoreography.LOVE_JET,
        GiftChoreography.BIRTHDAY_PARTY -> {
            drawStageSearchlights(theme.secondary, theme.primary, t, masterAlpha, count = 4)
        }
        GiftChoreography.GALA_FIREWORKS -> {
            drawStageSearchlights(theme.glow, theme.accent, t, masterAlpha, count = 2)
        }
        GiftChoreography.PEACH_BLOSSOM_WHIRL,
        GiftChoreography.ROSE_PETAL_STORM -> {
            drawPeachVortexRibbons(theme, t, masterAlpha)
        }
        else -> Unit
    }
}

/** 分礼物定制舞台中央背光与几何阵纹（取代旧版统一双圆环，确保每种礼物第一眼即截然不同）。 */
internal fun DrawScope.drawGiftStageAura(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    maxRadius: Float,
    pose: StageArtworkPose,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val glowPulse = 0.90f + 0.10f * sin((t * 4.5f).toDouble()).toFloat()
    val auraCenter = Offset(
        stageCenter.x + pose.offsetXWidthRatio * size.width,
        stageCenter.y + pose.offsetYDp.dp.toPx(),
    )
    val focusCenter = if (theme.choreography == GiftChoreography.ROCKET_LAUNCH || theme.choreography == GiftChoreography.LOVE_JET) {
        auraCenter
    } else {
        stageCenter
    }
    val glowR = maxRadius * 1.15f * glowPulse
    drawCircle(
        brush = Brush.radialGradient(
            colors = listOf(
                theme.primary.copy(alpha = 0.44f * masterAlpha * pose.alpha.coerceAtLeast(0.25f)),
                theme.glow.copy(alpha = 0.24f * masterAlpha),
                theme.secondary.copy(alpha = 0.10f * masterAlpha),
                Color.Transparent,
            ),
            center = focusCenter,
            radius = glowR,
        ),
        radius = glowR,
        center = focusCenter,
    )

    when (theme.choreography) {
        GiftChoreography.ROSE_PETAL_STORM,
        GiftChoreography.PEACH_BLOSSOM_WHIRL -> {
            // 浪漫柔和花影波瓣光晕 + 双层丝带涡旋（绝不使用赛博圆环）
            val petalCount = if (theme.choreography == GiftChoreography.PEACH_BLOSSOM_WHIRL) 5 else 8
            rotate(degrees = t * 22f, pivot = stageCenter) {
                for (i in 0 until petalCount) {
                    rotate(degrees = i * (360f / petalCount), pivot = stageCenter) {
                        val rx = 62.dp.toPx()
                        val ry = 138.dp.toPx() * glowPulse
                        drawOval(
                            brush = Brush.verticalGradient(
                                listOf(theme.primary.copy(alpha = 0.34f * masterAlpha), Color.Transparent),
                            ),
                            topLeft = Offset(stageCenter.x - rx, stageCenter.y - ry),
                            size = Size(rx * 2f, ry * 1.35f),
                        )
                    }
                }
            }
        }
        GiftChoreography.GALA_FIREWORKS -> {
            // 烟花礼炮核心瞬间闪光波，舞台主体留白衬托满天绽放菊花烟花
            val flash = (1f - (p * 3.5f).coerceIn(0f, 1f)) * masterAlpha
            if (flash > 0.02f) {
                drawCircle(Color.White.copy(alpha = flash * 0.7f), maxRadius * 0.72f, stageCenter)
            }
        }
        GiftChoreography.GOLDEN_LION_ROAR -> {
            // 狂霸日蚀锯齿太阳焰环 + 14道王者放射烈焰束
            val roar = lionRoarIntensity(p)
            drawRadialSpokedRays(stageCenter, maxRadius * (1.05f + roar * 0.25f), theme.primary, theme.secondary, 14, t * 32f, 0.36f * masterAlpha)
            for (r in 0 until 2) {
                val ringR = (88f + r * 36f + roar * 26f).dp.toPx()
                drawCircle(theme.primary.copy(alpha = (0.75f - r * 0.2f) * masterAlpha), ringR, stageCenter, style = Stroke(width = (3.8f - r).dp.toPx()))
            }
        }
        GiftChoreography.BATTLE_DRUM_BEAT -> {
            // 随鼓点脉动扩展的三层声波冲击环
            val pulse = drumBeatPulse(p)
            for (w in 0 until 3) {
                val rr = (76f + w * 32f + pulse * (28f + w * 14f)).dp.toPx()
                val c = when (w) { 0 -> theme.secondary; 1 -> theme.primary; else -> theme.accent }
                drawCircle(c.copy(alpha = (0.75f - w * 0.16f) * masterAlpha), rr, stageCenter, style = Stroke(width = (4.2f - w * 0.9f).dp.toPx()))
            }
        }
        GiftChoreography.HEART_BUBBLE_POP -> {
            // 同心扩散霓虹大爱心波纹（紧扣泡泡/比心主题）
            for (h in 0 until 3) {
                val cycle = ((p * 1.5f + h * 0.33f) % 1f)
                val hr = (56f + cycle * 118f).dp.toPx()
                val ha = (1f - cycle) * 0.78f * masterAlpha
                drawHeartStroke(stageCenter, hr, (if (h % 2 == 0) theme.primary else theme.accent).copy(alpha = ha), 3.2.dp.toPx())
            }
        }
        GiftChoreography.PANDA_BOUNCE -> {
            // 萌力Q弹翡翠能量跳跳床光圈 + 俏皮芒星
            val hopR = (96f + 16f * sin((t * 6f).toDouble()).toFloat()).dp.toPx()
            drawOval(
                color = theme.primary.copy(alpha = 0.58f * masterAlpha),
                topLeft = Offset(stageCenter.x - hopR, stageCenter.y + 62.dp.toPx()),
                size = Size(hopR * 2f, 24.dp.toPx()),
                style = Stroke(width = 3.dp.toPx()),
            )
            drawRadialSpokedRays(stageCenter, maxRadius * 0.85f, theme.primary, theme.secondary, 8, t * 28f, 0.24f * masterAlpha)
        }
        GiftChoreography.SWEET_DONUT -> {
            // 炫彩多巴胺12色糖霜大风车辐射背景
            drawRadialSpokedRays(stageCenter, maxRadius * 1.12f, theme.primary, theme.secondary, 12, t * 48f, 0.34f * masterAlpha)
        }
        GiftChoreography.CYBER_GG_NEON -> {
            // 双重逆向旋转六边形全息科技护盾
            listOf(1f to theme.primary, -1f to theme.secondary).forEachIndexed { idx, (dir, c) ->
                val polyR = (98f + idx * 32f).dp.toPx()
                rotate(degrees = t * 42f * dir, pivot = stageCenter) {
                    val path = Path()
                    for (v in 0 until 6) {
                        val a = v * (PI.toFloat() / 3f)
                        val pt = Offset(stageCenter.x + cos(a) * polyR, stageCenter.y + sin(a) * polyR)
                        if (v == 0) path.moveTo(pt.x, pt.y) else path.lineTo(pt.x, pt.y)
                    }
                    path.close()
                    drawPath(path, c.copy(alpha = 0.34f * masterAlpha), style = Stroke(width = 9.dp.toPx()))
                    drawPath(path, Color.White.copy(alpha = 0.85f * masterAlpha), style = Stroke(width = 2.2.dp.toPx()))
                }
            }
        }
        GiftChoreography.DREAM_CASTLE,
        GiftChoreography.ROYAL_CROWN,
        GiftChoreography.DIAMOND_PROPOSAL,
        GiftChoreography.BIRTHDAY_PARTY -> {
            drawRadialSpokedRays(stageCenter, maxRadius * 1.15f, theme.accent, theme.primary, 16, t * 22f, 0.34f * masterAlpha)
            for (s in 0 until 8) {
                val r = (if (s % 2 == 0) 104 else 142).dp.toPx()
                val a = t * 1.6f + s * (2f * PI.toFloat() / 8f)
                drawFourPointStar(
                    Offset(stageCenter.x + cos(a) * r, stageCenter.y + sin(a) * r),
                    (if (s % 2 == 0) 10.dp else 7.dp).toPx(),
                    (if (s % 2 == 0) theme.accent else Color.White).copy(alpha = 0.92f * masterAlpha),
                    t * 95f + s * 45f,
                )
            }
        }
        else -> {
            drawRadialSpokedRays(focusCenter, maxRadius * 0.96f, theme.accent, theme.primary, 10, t * 20f, 0.28f * masterAlpha)
        }
    }
}

/** 绘制中心与全屏主体动态特效（火箭尾焰激波、专机彩虹航迹、十连高空烟花、战鼓音浪条、雄狮闪电、泡泡竹影等）。 */
internal fun DrawScope.drawGiftSpecialMidground(
    theme: GiftThemeSpec,
    pose: StageArtworkPose,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val stageCenter = Offset(size.width * 0.5f, size.height * STAGE_CENTER_Y_FRAC)
    when (theme.choreography) {
        GiftChoreography.ROCKET_LAUNCH -> drawRocketLaunchShow(theme, pose, p, t, masterAlpha)
        GiftChoreography.LOVE_JET -> drawAirplaneFlightTrail(theme, pose, p, t, masterAlpha)
        GiftChoreography.GALA_FIREWORKS -> drawMultiShellFireworks(theme, p, masterAlpha)
        GiftChoreography.BATTLE_DRUM_BEAT -> drawDrumEqualizerShow(theme, stageCenter, p, t, masterAlpha)
        GiftChoreography.GOLDEN_LION_ROAR -> drawLightningVolley(theme, stageCenter, t, lionRoarIntensity(p) + 0.35f, masterAlpha)
        GiftChoreography.CYBER_GG_NEON -> drawLightningVolley(theme, stageCenter, t, 1.0f - p * 0.45f, masterAlpha)
        GiftChoreography.DIAMOND_PROPOSAL,
        GiftChoreography.ROYAL_CROWN -> drawDiamondPrismCrossAndOrbits(theme, stageCenter, t, masterAlpha)
        GiftChoreography.BIRTHDAY_PARTY -> drawPartyBalloons(theme, p, t, masterAlpha)
        GiftChoreography.PERFUME_MIST -> drawPerfumeMistShow(theme, stageCenter, p, t, masterAlpha)
        GiftChoreography.AROMA_COFFEE -> drawCoffeeSteamWisps(theme, stageCenter, p, t, masterAlpha)
        GiftChoreography.DREAM_CASTLE -> drawCastleFountainsAndRunes(theme, stageCenter, t, masterAlpha)
        GiftChoreography.HEART_BUBBLE_POP,
        GiftChoreography.OCEAN_HEART -> drawBubbleColumns(theme, p, t, masterAlpha)
        GiftChoreography.PANDA_BOUNCE -> drawBambooSideFrames(theme, t, masterAlpha)
        GiftChoreography.ROSE_PETAL_STORM -> drawRoseSilkWaves(theme, stageCenter, t, masterAlpha)
        else -> Unit
    }
}

/** 绘制各式高精几何粒子（花瓣、五瓣桃花、竹叶、糖针、气泡、棱钻、星芒等）。 */
internal fun DrawScope.drawThemedParticles(
    particles: List<GiftParticleSpec>,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val maxBurstRadius = size.minDimension * 0.62f
    particles.forEachIndexed { idx, spec ->
        val localP = ((p - spec.delayFraction) / (1f - spec.delayFraction).coerceAtLeast(0.25f)).coerceIn(0f, 1f)
        if (localP <= 0f || localP >= 1f) return@forEachIndexed

        val px: Float
        val py: Float
        if (spec.isRainMode) {
            val baseX = size.width * spec.startXFrac
            val baseY = size.height * spec.startYFrac
            val driftX = if (spec.startYFrac > 0.7f) {
                sin((localP * spec.swayFreq * PI + idx).toDouble()).toFloat() * spec.swayAmp.dp.toPx()
            } else {
                // 玫瑰花瓣等由右上向左下浪漫斜飘
                -localP * size.width * 0.18f + sin((localP * spec.swayFreq * PI + idx).toDouble()).toFloat() * spec.swayAmp.dp.toPx()
            }
            val moveY = if (spec.startYFrac > 0.7f) {
                -localP * size.height * (0.72f + (idx % 4) * 0.12f)
            } else {
                localP * size.height * (0.95f + (idx % 3) * 0.14f)
            }
            px = baseX + driftX
            py = baseY + moveY
        } else if (spec.isSpiralMode) {
            val swirlAngle = spec.angleRad + localP * 5.2f * PI.toFloat() * (if (idx % 2 == 0) 1f else -1f)
            val spiralRadius = maxBurstRadius * (0.14f + localP * spec.speedFactor * 1.15f)
            px = size.width * spec.startXFrac + cos(swirlAngle) * spiralRadius
            py = size.height * spec.startYFrac + sin(swirlAngle) * spiralRadius * 0.88f
        } else {
            val burstEase = 1f - (1f - localP) * (1f - localP) * (1f - localP)
            val dist = maxBurstRadius * spec.speedFactor * burstEase
            val gravityDrop = (localP * localP) * maxBurstRadius * 0.55f * spec.gravityFactor
            val sway = sin((localP * spec.swayFreq * PI + idx).toDouble()).toFloat() * spec.swayAmp.dp.toPx()
            px = size.width * spec.startXFrac + cos(spec.angleRad) * dist + sway
            py = size.height * spec.startYFrac + sin(spec.angleRad) * dist + gravityDrop
        }

        val twinkle = 0.78f + 0.22f * sin((t * 14f + idx * 1.7f).toDouble()).toFloat()
        val lifeAlpha = (if (localP < 0.10f) localP / 0.10f else 1f - (localP - 0.10f) / 0.90f)
            .coerceIn(0f, 1f) * masterAlpha * twinkle
        val radiusPx = spec.sizeDp.dp.toPx() * (0.64f + 0.46f * sin(localP * PI).toFloat())
        val drawColor = spec.color.copy(alpha = lifeAlpha)
        val center = Offset(px, py)
        val rot = t * 65f * spec.spinSpeed + idx * 29f

        when (spec.kind) {
            GiftParticleKind.STAR -> drawFourPointStar(center, radiusPx * 1.25f, drawColor, rot)
            GiftParticleKind.HEART -> drawHeartShape(center, radiusPx * 1.15f, drawColor)
            GiftParticleKind.CONFETTI -> drawSpinningConfetti(center, radiusPx, drawColor, t, spec.spinSpeed, idx)
            GiftParticleKind.ORB -> {
                drawCircle(drawColor.copy(alpha = lifeAlpha * 0.35f), radiusPx * 1.7f, center)
                drawCircle(Color.White.copy(alpha = lifeAlpha * 0.9f), radiusPx * 0.6f, center)
            }
            GiftParticleKind.ROSE_PETAL -> drawRosePetal(center, radiusPx * 1.25f, drawColor, rot, t + idx)
            GiftParticleKind.BLOSSOM -> drawPeachBlossom(center, radiusPx * 1.2f, drawColor, rot)
            GiftParticleKind.BAMBOO_LEAF -> drawBambooLeaf(center, radiusPx * 1.35f, drawColor, rot)
            GiftParticleKind.SPRINKLE -> drawCandySprinkle(center, radiusPx * 1.15f, drawColor, rot)
            GiftParticleKind.BUBBLE -> drawGlossyBubble(center, radiusPx * 1.45f, drawColor)
            GiftParticleKind.DIAMOND_SHARD -> drawDiamondShard(center, radiusPx * 1.2f, drawColor, rot)
            GiftParticleKind.SPARK_STREAK -> drawSparkStreak(center, radiusPx * 1.8f, drawColor, spec.angleRad)
        }
    }
}

private fun DrawScope.drawAuroraCurtains(theme: GiftThemeSpec, t: Float, masterAlpha: Float) {
    val colors = listOf(theme.accent, theme.secondary, theme.glow, theme.primary)
    for (i in 0 until 6) {
        val xBase = size.width * (0.1f + i * 0.16f) + sin((t * 1.4f + i).toDouble()).toFloat() * 34.dp.toPx()
        val width = size.width * 0.24f
        val topH = size.height * (0.44f + 0.08f * cos((t * 2f + i).toDouble()).toFloat())
        val c = colors[i % colors.size]
        drawRect(
            brush = Brush.verticalGradient(
                listOf(
                    Color.Transparent,
                    c.copy(alpha = 0.24f * masterAlpha),
                    c.copy(alpha = 0.08f * masterAlpha),
                    Color.Transparent,
                ),
                startY = 0f,
                endY = topH,
            ),
            topLeft = Offset(xBase - width / 2f, 0f),
            size = Size(width, topH),
        )
    }
}

private fun DrawScope.drawStageSearchlights(
    c1: Color,
    c2: Color,
    t: Float,
    masterAlpha: Float,
    count: Int,
) {
    for (i in 0 until count) {
        val fromLeft = i % 2 == 0
        val pivotX = if (fromLeft) size.width * (0.08f + (i / 2) * 0.14f) else size.width * (0.92f - (i / 2) * 0.14f)
        val pivot = Offset(pivotX, size.height)
        val swing = sin((t * (2.1f + i * 0.3f) + i * 1.5f).toDouble()).toFloat() * 24f
        val baseAngle = if (fromLeft) -68f + swing else -112f - swing
        val rad1 = (baseAngle - 8f) * PI.toFloat() / 180f
        val rad2 = (baseAngle + 8f) * PI.toFloat() / 180f
        val beamLen = size.height * 1.08f
        val path = Path().apply {
            moveTo(pivot.x, pivot.y)
            lineTo(pivot.x + cos(rad1) * beamLen, pivot.y + sin(rad1) * beamLen)
            lineTo(pivot.x + cos(rad2) * beamLen, pivot.y + sin(rad2) * beamLen)
            close()
        }
        val color = if (fromLeft) c1 else c2
        drawPath(
            path = path,
            brush = Brush.linearGradient(
                listOf(color.copy(alpha = 0.24f * masterAlpha), Color.Transparent),
                start = pivot,
                end = Offset(pivot.x, size.height * 0.05f),
            ),
        )
    }
}

private fun DrawScope.drawGoldenLiquidRain(gold: Color, t: Float, masterAlpha: Float) {
    repeat(24) { idx ->
        val x = size.width * ((idx * 0.043f + 0.02f) % 1f)
        val speed = 0.7f + (idx % 4) * 0.25f
        val cy = ((t * speed + idx * 0.19f) % 1.2f) * size.height
        val len = (36f + (idx % 3) * 26f).dp.toPx()
        drawLine(
            color = gold.copy(alpha = 0.42f * masterAlpha),
            start = Offset(x, cy - len),
            end = Offset(x, cy),
            strokeWidth = 2.2.dp.toPx(),
            cap = StrokeCap.Round,
        )
        drawCircle(
            color = Color.White.copy(alpha = 0.72f * masterAlpha),
            radius = 2.dp.toPx(),
            center = Offset(x, cy),
        )
    }
}

private fun DrawScope.drawOceanCausticBeams(theme: GiftThemeSpec, t: Float, masterAlpha: Float) {
    drawRect(
        brush = Brush.verticalGradient(
            listOf(
                theme.secondary.copy(alpha = 0.24f * masterAlpha),
                theme.primary.copy(alpha = 0.14f * masterAlpha),
                Color.Transparent,
            ),
        ),
    )
    for (i in 0 until 5) {
        val topX = size.width * (0.12f + i * 0.19f) + sin((t * 1.3f + i).toDouble()).toFloat() * 20.dp.toPx()
        val botX = topX + size.width * 0.14f
        val wTop = 18.dp.toPx()
        val wBot = 68.dp.toPx()
        val beamPath = Path().apply {
            moveTo(topX - wTop, 0f)
            lineTo(topX + wTop, 0f)
            lineTo(botX + wBot, size.height * 0.85f)
            lineTo(botX - wBot, size.height * 0.85f)
            close()
        }
        drawPath(
            path = beamPath,
            brush = Brush.verticalGradient(
                listOf(theme.accent.copy(alpha = 0.18f * masterAlpha), Color.Transparent),
                startY = 0f,
                endY = size.height * 0.85f,
            ),
        )
    }
}

private fun DrawScope.drawRainbowArch(t: Float, masterAlpha: Float) {
    val bands = listOf(
        Color(0xFFFF3D7F),
        Color(0xFFFF9100),
        Color(0xFFFFEA00),
        Color(0xFF00E676),
        Color(0xFF00E5FF),
        Color(0xFFD500F9),
    )
    val arcCenter = Offset(size.width * 0.5f, size.height * (STAGE_CENTER_Y_FRAC + 0.12f))
    val baseRadius = size.minDimension * 0.52f
    val pulse = 0.97f + 0.03f * sin((t * 3.2f).toDouble()).toFloat()
    bands.forEachIndexed { idx, color ->
        val r = (baseRadius - idx * 9.dp.toPx()) * pulse
        val topLeft = Offset(arcCenter.x - r, arcCenter.y - r)
        val arcSize = Size(r * 2f, r * 2f)
        drawArc(
            color = color.copy(alpha = 0.24f * masterAlpha),
            startAngle = 190f,
            sweepAngle = 160f,
            useCenter = false,
            topLeft = topLeft,
            size = arcSize,
            style = Stroke(width = 16.dp.toPx(), cap = StrokeCap.Round),
        )
        drawArc(
            color = color.copy(alpha = 0.62f * masterAlpha),
            startAngle = 190f,
            sweepAngle = 160f,
            useCenter = false,
            topLeft = topLeft,
            size = arcSize,
            style = Stroke(width = 6.5.dp.toPx(), cap = StrokeCap.Round),
        )
    }
}

private fun DrawScope.drawPeachVortexRibbons(theme: GiftThemeSpec, t: Float, masterAlpha: Float) {
    val center = Offset(size.width * 0.5f, size.height * STAGE_CENTER_Y_FRAC)
    for (arm in 0 until 2) {
        val path = Path()
        val baseRot = arm * PI.toFloat() + t * 2.6f
        for (step in 0..38) {
            val frac = step / 38f
            val angle = baseRot + frac * 4.2f * PI.toFloat()
            val radius = size.minDimension * (0.06f + frac * 0.52f)
            val pt = Offset(center.x + cos(angle) * radius, center.y + sin(angle) * radius * 0.88f)
            if (step == 0) path.moveTo(pt.x, pt.y) else path.lineTo(pt.x, pt.y)
        }
        val color = if (arm == 0) theme.primary else theme.accent
        drawPath(
            path = path,
            color = color.copy(alpha = 0.24f * masterAlpha),
            style = Stroke(width = 14.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        drawPath(
            path = path,
            color = color.copy(alpha = 0.58f * masterAlpha),
            style = Stroke(width = 4.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

private fun DrawScope.drawRocketLaunchShow(
    theme: GiftThemeSpec,
    pose: StageArtworkPose,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val stageCenter = Offset(size.width * 0.5f, size.height * STAGE_CENTER_Y_FRAC)
    val rocketPos = Offset(
        stageCenter.x + pose.offsetXWidthRatio * size.width,
        stageCenter.y + pose.offsetYDp.dp.toPx(),
    )
    if (p < 0.78f) {
        // 左右超音速速度线，营造突破音障疾驰感
        if (p > 0.25f) {
            repeat(10) { s ->
                val sx = size.width * (if (s % 2 == 0) 0.08f + (s / 2) * 0.04f else 0.92f - (s / 2) * 0.04f)
                val cycle = ((t * 2.8f + s * 0.17f) % 1f)
                val sy = cycle * size.height
                val len = 68.dp.toPx()
                drawLine(
                    color = theme.secondary.copy(alpha = 0.45f * masterAlpha),
                    start = Offset(sx, sy),
                    end = Offset(sx, sy + len),
                    strokeWidth = 2.4.dp.toPx(),
                    cap = StrokeCap.Round,
                )
            }
        }
        // 火箭尾部喷射等离子焰柱与音爆锥环
        val trailLen = if (p < 0.25f) 115.dp.toPx() * (0.45f + p * 3f) else 310.dp.toPx()
        val tailStart = Offset(rocketPos.x, rocketPos.y + 42.dp.toPx())
        val tailEnd = Offset(rocketPos.x - 18.dp.toPx(), (rocketPos.y + trailLen).coerceAtMost(size.height))
        drawLine(
            brush = Brush.verticalGradient(
                listOf(Color.White, theme.secondary, theme.primary, Color.Transparent),
                startY = tailStart.y,
                endY = tailEnd.y,
            ),
            start = tailStart,
            end = tailEnd,
            strokeWidth = 30.dp.toPx(),
            cap = StrokeCap.Round,
        )
        drawLine(
            color = Color.White.copy(alpha = 0.96f * masterAlpha),
            start = tailStart,
            end = Offset(tailStart.x, (tailStart.y + trailLen * 0.55f).coerceAtMost(size.height)),
            strokeWidth = 10.dp.toPx(),
            cap = StrokeCap.Round,
        )

        // 起飞底部翻涌云团
        val smokeAlpha = (masterAlpha * (1f - ((p - 0.35f) / 0.35f).coerceIn(0f, 1f))).coerceIn(0f, 1f)
        if (smokeAlpha > 0.02f) {
            val baseSmokeY = stageCenter.y + 215.dp.toPx()
            for (s in -4..4) {
                val spread = (1f + p * 2.4f) * abs(s) * 28.dp.toPx()
                val sx = stageCenter.x + (if (s < 0) -spread else spread)
                val sy = baseSmokeY + sin((t * 14f + s).toDouble()).toFloat() * 6.dp.toPx()
                val r = (24f + (4 - abs(s)) * 7f).dp.toPx() * (0.7f + p)
                drawCircle(theme.secondary.copy(alpha = 0.28f * smokeAlpha), r * 1.25f, Offset(sx, sy))
                drawCircle(Color.White.copy(alpha = 0.54f * smokeAlpha), r * 0.85f, Offset(sx, sy))
            }
        }

        // 音爆椭圆光环
        if (p > 0.25f) {
            val machCount = 3
            for (m in 0 until machCount) {
                val mp = (((p - 0.25f) * 2.5f - m * 0.28f) % 1f).coerceIn(0f, 1f)
                val ry = rocketPos.y + (60 + m * 75).dp.toPx()
                drawOval(
                    color = theme.secondary.copy(alpha = (1f - mp) * 0.78f * masterAlpha),
                    topLeft = Offset(rocketPos.x - (34 + mp * 85).dp.toPx(), ry),
                    size = Size((68 + mp * 170).dp.toPx(), (22 + mp * 20).dp.toPx()),
                    style = Stroke(width = 3.dp.toPx()),
                )
            }
        }
    } else {
        // 冲天顶端高空爆裂璀璨烟花
        val burstP = ((p - 0.78f) / 0.22f).coerceIn(0f, 1f)
        val apex = Offset(size.width * 0.56f, size.height * 0.20f)
        drawCircle(
            brush = Brush.radialGradient(
                listOf(Color.White.copy(alpha = (1f - burstP) * masterAlpha), theme.accent.copy(alpha = (1f - burstP) * 0.65f), Color.Transparent),
                center = apex,
                radius = size.minDimension * (0.28f + burstP * 0.48f),
            ),
            radius = size.minDimension * (0.28f + burstP * 0.48f),
            center = apex,
        )
        drawCircle(
            color = theme.secondary.copy(alpha = (1f - burstP) * masterAlpha),
            radius = size.minDimension * burstP * 0.56f,
            center = apex,
            style = Stroke(width = 4.dp.toPx()),
        )
    }
}

private fun DrawScope.drawAirplaneFlightTrail(
    theme: GiftThemeSpec,
    pose: StageArtworkPose,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val stageCenter = Offset(size.width * 0.5f, size.height * STAGE_CENTER_Y_FRAC)
    val planeCenter = Offset(
        stageCenter.x + pose.offsetXWidthRatio * size.width,
        stageCenter.y + pose.offsetYDp.dp.toPx(),
    )
    // 跟随专机尾部拖曳出的多层彩虹心动尾迹（外发光+实心高亮丝带）
    val rainbow = listOf(theme.primary, theme.accent, theme.secondary, Color(0xFFB388FF), Color.White, theme.primary)
    rainbow.forEachIndexed { idx, bandColor ->
        val trailPath = Path()
        val ySpread = (idx - 2.5f) * 7.5.dp.toPx()
        for (step in 0..18) {
            val frac = step / 18f
            val px = planeCenter.x - frac * size.width * 0.60f
            val py = planeCenter.y + frac * size.height * 0.25f + ySpread +
                sin((frac * 6f - t * 8f).toDouble()).toFloat() * 5.dp.toPx()
            if (step == 0) trailPath.moveTo(px, py) else trailPath.lineTo(px, py)
        }
        drawPath(
            path = trailPath,
            color = bandColor.copy(alpha = 0.26f * pose.alpha * masterAlpha),
            style = Stroke(width = 11.dp.toPx(), cap = StrokeCap.Round),
        )
        drawPath(
            path = trailPath,
            color = bandColor.copy(alpha = (0.82f - idx * 0.06f) * pose.alpha * masterAlpha),
            style = Stroke(width = 4.5.dp.toPx(), cap = StrokeCap.Round),
        )
    }
    // 机尾撒落连串空投大爱心
    for (h in 1..7) {
        val frac = h / 7.5f
        val hx = planeCenter.x - frac * size.width * 0.48f
        val hy = planeCenter.y + frac * size.height * 0.24f + (h * 11).dp.toPx() + sin((t * 6f + h).toDouble()).toFloat() * 4.dp.toPx()
        drawHeartShape(
            Offset(hx, hy),
            (13f - h).coerceAtLeast(5.5f).dp.toPx(),
            (if (h % 2 == 0) theme.primary else theme.accent).copy(alpha = 0.90f * pose.alpha),
        )
    }
}

private fun DrawScope.drawMultiShellFireworks(
    theme: GiftThemeSpec,
    p: Float,
    masterAlpha: Float,
) {
    // 10 枚连环高空牡丹烟花（从第 0 秒起立即可见 3 枚齐射，覆盖上空及两侧全屏）
    data class Shell(val launchAt: Float, val xFrac: Float, val peakYFrac: Float, val scale: Float, val color: Color)
    val shells = listOf(
        Shell(0.00f, 0.18f, 0.20f, 1.12f, theme.primary),
        Shell(0.01f, 0.82f, 0.22f, 1.08f, theme.secondary),
        Shell(0.03f, 0.50f, 0.14f, 1.22f, theme.accent),
        Shell(0.05f, 0.22f, 0.46f, 1.02f, theme.glow),
        Shell(0.07f, 0.80f, 0.48f, 1.02f, theme.primary),
        Shell(0.24f, 0.34f, 0.26f, 1.15f, theme.secondary),
        Shell(0.32f, 0.72f, 0.24f, 1.12f, theme.accent),
        Shell(0.42f, 0.50f, 0.44f, 1.18f, theme.primary),
        Shell(0.52f, 0.22f, 0.19f, 1.05f, theme.glow),
        Shell(0.60f, 0.78f, 0.36f, 1.15f, theme.secondary),
    )
    shells.forEachIndexed { sIdx, shell ->
        val local = ((p - shell.launchAt) / 0.42f).coerceIn(0f, 1f)
        if (local <= 0f || local >= 1f) return@forEachIndexed
        val target = Offset(size.width * shell.xFrac, size.height * shell.peakYFrac)
        if (local < 0.16f) {
            val rise = local / 0.16f
            val y = size.height * 0.84f + (target.y - size.height * 0.84f) * rise
            drawLine(
                color = shell.color.copy(alpha = 0.45f * masterAlpha),
                start = Offset(target.x, (y + 54.dp.toPx()).coerceAtMost(size.height)),
                end = Offset(target.x, y),
                strokeWidth = 9.dp.toPx(),
                cap = StrokeCap.Round,
            )
            drawLine(
                color = Color.White.copy(alpha = 0.95f * masterAlpha),
                start = Offset(target.x, (y + 42.dp.toPx()).coerceAtMost(size.height)),
                end = Offset(target.x, y),
                strokeWidth = 3.2.dp.toPx(),
                cap = StrokeCap.Round,
            )
            drawCircle(Color.White.copy(alpha = masterAlpha), 5.5.dp.toPx(), Offset(target.x, y))
        } else {
            val boom = ((local - 0.16f) / 0.84f).coerceIn(0f, 1f)
            val eased = 1f - (1f - boom) * (1f - boom)
            val fade = (1f - boom * boom).coerceIn(0f, 1f) * masterAlpha
            val maxR = size.minDimension * 0.30f * shell.scale
            val rays = 24
            // 中心爆炸强白金闪光
            drawCircle(
                brush = Brush.radialGradient(
                    listOf(Color.White.copy(alpha = fade * 0.65f), shell.color.copy(alpha = fade * 0.38f), Color.Transparent),
                    center = target,
                    radius = maxR * (0.45f + 0.55f * eased),
                ),
                radius = maxR * (0.45f + 0.55f * eased),
                center = target,
            )
            for (r in 0 until rays) {
                val a = r * (2f * PI.toFloat() / rays) + sIdx * 0.26f
                val distInner = maxR * eased * 0.22f
                val distOuter = maxR * eased * (if (r % 2 == 0) 1.0f else 0.72f)
                val drop = boom * boom * 32.dp.toPx()
                val pStart = Offset(target.x + cos(a) * distInner, target.y + sin(a) * distInner + drop * 0.25f)
                val pEnd = Offset(target.x + cos(a) * distOuter, target.y + sin(a) * distOuter + drop)
                val rayColor = when (r % 3) { 0 -> shell.color; 1 -> theme.accent; else -> Color.White }
                // 外层宽霓虹辉光 + 内层亮线 + 星点末端
                drawLine(rayColor.copy(alpha = fade * 0.38f), pStart, pEnd, strokeWidth = 10.dp.toPx(), cap = StrokeCap.Round)
                drawLine(rayColor.copy(alpha = fade * 0.96f), pStart, pEnd, strokeWidth = 3.4.dp.toPx(), cap = StrokeCap.Round)
                drawCircle(Color.White.copy(alpha = fade), 3.2.dp.toPx(), pEnd)
            }
            drawCircle(
                color = shell.color.copy(alpha = fade * 0.55f),
                radius = maxR * eased * 0.82f,
                center = target,
                style = Stroke(width = 2.6.dp.toPx()),
            )
        }
    }
}

private fun DrawScope.drawDrumEqualizerShow(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val pulse = drumBeatPulse(p)
    // 中心鼓点声浪爆发冲击圈 + 鼓槌交叉劈击弧光
    if (pulse > 0.04f) {
        drawCircle(
            color = theme.secondary.copy(alpha = pulse * 0.35f * masterAlpha),
            radius = size.minDimension * (0.20f + (1f - pulse) * 0.38f),
            center = stageCenter,
            style = Stroke(width = 14.dp.toPx()),
        )
        drawCircle(
            color = Color.White.copy(alpha = pulse * 0.9f * masterAlpha),
            radius = size.minDimension * (0.20f + (1f - pulse) * 0.38f),
            center = stageCenter,
            style = Stroke(width = 4.dp.toPx()),
        )
    }
    listOf(-38f, 38f).forEachIndexed { idx, tilt ->
        rotate(degrees = tilt + sin((t * 14f + idx * 2f).toDouble()).toFloat() * 14f, pivot = stageCenter) {
            val r = 132.dp.toPx()
            drawArc(
                color = (if (idx == 0) theme.primary else theme.secondary).copy(alpha = 0.65f * masterAlpha),
                startAngle = -35f,
                sweepAngle = 70f,
                useCenter = false,
                topLeft = Offset(stageCenter.x - r, stageCenter.y - r),
                size = Size(r * 2f, r * 2f),
                style = Stroke(width = 5.dp.toPx(), cap = StrokeCap.Round),
            )
        }
    }
    // 屏幕底部 28 根霓虹频谱柱 + 发光白金浮帽
    val bars = 28
    val barGap = size.width / (bars + 1)
    val baseY = size.height
    for (b in 0 until bars) {
        val wave = abs(sin((t * 11f + b * 0.52f).toDouble()).toFloat())
        val h = (24f + wave * 74f + pulse * 96f).dp.toPx()
        val bx = barGap * (b + 0.5f)
        val c = when (b % 3) { 0 -> theme.primary; 1 -> theme.secondary; else -> theme.accent }
        drawRoundRect(
            color = c.copy(alpha = 0.28f * masterAlpha),
            topLeft = Offset(bx - barGap * 0.42f, baseY - h - 4.dp.toPx()),
            size = Size(barGap * 0.84f, h + 4.dp.toPx()),
            cornerRadius = CornerRadius(6.dp.toPx()),
        )
        drawRoundRect(
            color = c.copy(alpha = 0.82f * masterAlpha),
            topLeft = Offset(bx - barGap * 0.25f, baseY - h),
            size = Size(barGap * 0.50f, h),
            cornerRadius = CornerRadius(4.dp.toPx()),
        )
        drawRoundRect(
            color = Color.White.copy(alpha = 0.92f * masterAlpha),
            topLeft = Offset(bx - barGap * 0.28f, baseY - h - 7.dp.toPx()),
            size = Size(barGap * 0.56f, 3.dp.toPx()),
            cornerRadius = CornerRadius(2.dp.toPx()),
        )
    }
}

private fun DrawScope.drawLightningVolley(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    t: Float,
    intensity: Float,
    masterAlpha: Float,
) {
    val alpha = (intensity.coerceIn(0.32f, 1f)) * masterAlpha
    val boltCount = 12
    val tick = (t * 15f).toInt()
    val rng = Random(tick * 131 + theme.choreography.ordinal)
    val maxR = size.minDimension * 0.62f
    for (b in 0 until boltCount) {
        val baseAngle = b * (2f * PI.toFloat() / boltCount) + rng.nextFloat() * 0.22f
        val path = Path().apply {
            moveTo(stageCenter.x, stageCenter.y)
            val segments = 6
            for (s in 1..segments) {
                val dist = maxR * (s / segments.toFloat())
                val jitter = (rng.nextFloat() - 0.5f) * 0.34f
                val a = baseAngle + jitter
                lineTo(stageCenter.x + cos(a) * dist, stageCenter.y + sin(a) * dist)
            }
        }
        val color = if (b % 2 == 0) theme.accent else theme.secondary
        // 三重电弧辉光：宽霓虹外晕 -> 亮彩主体 -> 纯白高压电芯
        drawPath(
            path = path,
            color = color.copy(alpha = 0.34f * alpha),
            style = Stroke(width = 14.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        drawPath(
            path = path,
            color = color.copy(alpha = 0.92f * alpha),
            style = Stroke(width = 4.6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        drawPath(
            path = path,
            color = Color.White.copy(alpha = 0.96f * alpha),
            style = Stroke(width = 1.8.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

private fun DrawScope.drawDiamondPrismCrossAndOrbits(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    t: Float,
    masterAlpha: Float,
) {
    // 水平与垂直炫目钻石折射十字炫光束
    val flarePulse = (0.62f + 0.38f * sin((t * 8f).toDouble()).toFloat()) * masterAlpha
    val flareW = size.width * 0.96f
    val flareH = size.height * 0.48f
    drawLine(
        brush = Brush.horizontalGradient(
            listOf(Color.Transparent, theme.secondary.copy(alpha = 0.85f * flarePulse), Color.White.copy(alpha = flarePulse), theme.primary.copy(alpha = 0.85f * flarePulse), Color.Transparent),
            startX = stageCenter.x - flareW / 2f,
            endX = stageCenter.x + flareW / 2f,
        ),
        start = Offset(stageCenter.x - flareW / 2f, stageCenter.y),
        end = Offset(stageCenter.x + flareW / 2f, stageCenter.y),
        strokeWidth = 6.dp.toPx(),
    )
    drawLine(
        brush = Brush.verticalGradient(
            listOf(Color.Transparent, theme.accent.copy(alpha = 0.85f * flarePulse), Color.White.copy(alpha = flarePulse), Color.Transparent),
            startY = stageCenter.y - flareH / 2f,
            endY = stageCenter.y + flareH / 2f,
        ),
        start = Offset(stageCenter.x, stageCenter.y - flareH / 2f),
        end = Offset(stageCenter.x, stageCenter.y + flareH / 2f),
        strokeWidth = 4.5.dp.toPx(),
    )
    // 交叉倾斜 3D 环绕星轨椭圆环
    listOf(-28f, 28f).forEachIndexed { idx, deg ->
        rotate(degrees = deg + sin((t * 2.2f + idx).toDouble()).toFloat() * 9f, pivot = stageCenter) {
            val rx = 152.dp.toPx()
            val ry = 48.dp.toPx()
            val c = if (idx == 0) theme.primary else theme.secondary
            drawOval(
                color = c.copy(alpha = 0.28f * masterAlpha),
                topLeft = Offset(stageCenter.x - rx, stageCenter.y - ry),
                size = Size(rx * 2f, ry * 2f),
                style = Stroke(width = 8.dp.toPx()),
            )
            drawOval(
                color = c.copy(alpha = 0.82f * masterAlpha),
                topLeft = Offset(stageCenter.x - rx, stageCenter.y - ry),
                size = Size(rx * 2f, ry * 2f),
                style = Stroke(width = 2.6.dp.toPx()),
            )
        }
    }
}

private fun DrawScope.drawPartyBalloons(
    theme: GiftThemeSpec,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    val colors = listOf(theme.primary, theme.secondary, theme.accent, theme.glow, Color(0xFFA855F7))
    for (i in 0 until 10) {
        val progress = ((p * 1.1f - (i % 4) * 0.08f)).coerceIn(0f, 1f)
        if (progress <= 0f) continue
        val side = if (i % 2 == 0) 0.08f + (i / 2) * 0.06f else 0.92f - (i / 2) * 0.06f
        val x = size.width * side + sin((t * 3.5f + i).toDouble()).toFloat() * 14.dp.toPx()
        val y = size.height * (0.98f - progress * 0.96f)
        val rx = 14.dp.toPx()
        val ry = 18.dp.toPx()
        val c = colors[i % colors.size].copy(alpha = 0.85f * masterAlpha)
        drawOval(c, topLeft = Offset(x - rx, y - ry), size = Size(rx * 2f, ry * 2f))
        drawCircle(Color.White.copy(alpha = 0.65f * masterAlpha), 3.dp.toPx(), Offset(x - rx * 0.35f, y - ry * 0.4f))
        drawLine(
            Color.White.copy(alpha = 0.45f * masterAlpha),
            Offset(x, y + ry),
            Offset(x + sin((t * 5f + i).toDouble()).toFloat() * 5.dp.toPx(), y + ry + 26.dp.toPx()),
            strokeWidth = 1.4.dp.toPx(),
        )
    }
}

private fun DrawScope.drawPerfumeMistShow(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    for (i in 0 until 8) {
        val angle = i * (2f * PI.toFloat() / 8f) + t * 0.8f
        val dist = (45f + (i % 3) * 38f + p * 85f).dp.toPx()
        val puffCenter = Offset(stageCenter.x + cos(angle) * dist, stageCenter.y + sin(angle) * dist * 0.82f)
        val r = (36f + (i % 2) * 22f).dp.toPx()
        val color = if (i % 2 == 0) theme.primary else theme.secondary
        drawCircle(
            brush = Brush.radialGradient(
                listOf(color.copy(alpha = 0.22f * masterAlpha), Color.Transparent),
                center = puffCenter,
                radius = r,
            ),
            radius = r,
            center = puffCenter,
        )
    }
}

private fun DrawScope.drawCoffeeSteamWisps(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    for (i in -2..2) {
        val path = Path()
        val baseX = stageCenter.x + i * 24.dp.toPx()
        val baseY = stageCenter.y - 42.dp.toPx()
        for (step in 0..20) {
            val frac = step / 20f
            val sx = baseX + sin((frac * 5f - t * 4f + i).toDouble()).toFloat() * 14.dp.toPx()
            val sy = baseY - frac * 170.dp.toPx()
            if (step == 0) path.moveTo(sx, sy) else path.lineTo(sx, sy)
        }
        drawPath(
            path = path,
            color = theme.accent.copy(alpha = 0.45f * masterAlpha * (1f - p * 0.25f)),
            style = Stroke(width = 4.dp.toPx(), cap = StrokeCap.Round),
        )
    }
}

private fun DrawScope.drawCastleFountainsAndRunes(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    t: Float,
    masterAlpha: Float,
) {
    // 左右双侧黄金礼花喷泉柱
    listOf(-1f, 1f).forEach { side ->
        val originX = stageCenter.x + side * size.width * 0.34f
        val originY = size.height * 0.72f
        for (k in 0 until 8) {
            val cycle = (t * 1.4f + k * 0.125f) % 1f
            val spreadX = side * cycle * 26.dp.toPx() * ((k % 3) - 1)
            val py = originY - cycle * size.height * 0.44f
            drawFourPointStar(
                Offset(originX + spreadX, py),
                (7f * (1f - cycle * 0.5f)).dp.toPx(),
                theme.primary.copy(alpha = (1f - cycle) * 0.9f * masterAlpha),
                rotationDeg = t * 140f + k * 30f,
            )
        }
    }
}

/** 绘制四角闪耀星芒（带中心亮核与弧形内凹星尖）。 */
internal fun DrawScope.drawFourPointStar(
    center: Offset,
    radius: Float,
    color: Color,
    rotationDeg: Float = 0f,
) {
    rotate(degrees = rotationDeg, pivot = center) {
        val inner = radius * 0.26f
        val path = Path().apply {
            moveTo(center.x, center.y - radius)
            quadraticTo(center.x + inner * 0.4f, center.y - inner * 0.4f, center.x + radius, center.y)
            quadraticTo(center.x + inner * 0.4f, center.y + inner * 0.4f, center.x, center.y + radius)
            quadraticTo(center.x - inner * 0.4f, center.y + inner * 0.4f, center.x - radius, center.y)
            quadraticTo(center.x - inner * 0.4f, center.y - inner * 0.4f, center.x, center.y - radius)
            close()
        }
        drawPath(path = path, color = color)
        drawCircle(
            color = Color.White.copy(alpha = (color.alpha * 0.9f).coerceIn(0f, 1f)),
            radius = radius * 0.22f,
            center = center,
        )
    }
}

/** 构建饱满三次贝塞尔爱心路径（供实心填充与同心霓虹描边复用）。 */
private fun buildHeartPath(center: Offset, radius: Float): Path {
    val w = radius * 1.15f
    val h = radius * 1.15f
    return Path().apply {
        moveTo(center.x, center.y + h * 0.72f)
        cubicTo(
            center.x - w * 1.15f, center.y + h * 0.10f,
            center.x - w * 0.65f, center.y - h * 0.85f,
            center.x, center.y - h * 0.28f,
        )
        cubicTo(
            center.x + w * 0.65f, center.y - h * 0.85f,
            center.x + w * 1.15f, center.y + h * 0.10f,
            center.x, center.y + h * 0.72f,
        )
        close()
    }
}

/** 绘制饱满三次贝塞尔爱心粒子（含外圈柔和微光）。 */
internal fun DrawScope.drawHeartShape(center: Offset, radius: Float, color: Color) {
    drawCircle(color.copy(alpha = color.alpha * 0.24f), radius * 1.35f, center)
    drawPath(path = buildHeartPath(center, radius), color = color)
}

/** 绘制双层霓虹描边爱心波纹。 */
private fun DrawScope.drawHeartStroke(center: Offset, radius: Float, color: Color, strokeWidthPx: Float) {
    val path = buildHeartPath(center, radius)
    drawPath(path, color.copy(alpha = color.alpha * 0.35f), style = Stroke(width = strokeWidthPx * 2.8f, join = StrokeJoin.Round))
    drawPath(path, color, style = Stroke(width = strokeWidthPx, join = StrokeJoin.Round))
}

/** 绘制模拟 3D 翻滚的流光彩带亮片。 */
internal fun DrawScope.drawSpinningConfetti(
    center: Offset,
    radius: Float,
    color: Color,
    timeSec: Float,
    spinSpeed: Float,
    seed: Int,
) {
    val tilt = cos((timeSec * spinSpeed + seed).toDouble()).toFloat()
    val halfW = radius * 0.95f
    val halfH = (radius * 0.52f * abs(tilt)).coerceAtLeast(1.5f)
    rotate(degrees = (timeSec * 55f * spinSpeed + seed * 37f) % 360f, pivot = center) {
        drawRoundRect(
            color = color,
            topLeft = Offset(center.x - halfW, center.y - halfH),
            size = Size(halfW * 2f, halfH * 2f),
            cornerRadius = CornerRadius(halfH * 0.5f, halfH * 0.5f),
        )
        drawLine(
            color = Color.White.copy(alpha = (color.alpha * 0.6f).coerceIn(0f, 1f)),
            start = Offset(center.x - halfW * 0.5f, center.y),
            end = Offset(center.x + halfW * 0.5f, center.y),
            strokeWidth = 1.2f,
            cap = StrokeCap.Round,
        )
    }
}

private fun DrawScope.drawRosePetal(
    center: Offset,
    radius: Float,
    color: Color,
    rotationDeg: Float,
    phase: Float,
) {
    val flutter = (0.45f + 0.55f * abs(cos(phase.toDouble()).toFloat()))
    drawCircle(color.copy(alpha = color.alpha * 0.22f), radius * 1.45f, center)
    rotate(degrees = rotationDeg, pivot = center) {
        val w = radius * 0.95f * flutter
        val h = radius * 1.25f
        val path = Path().apply {
            moveTo(center.x, center.y - h)
            cubicTo(center.x + w * 1.2f, center.y - h * 0.35f, center.x + w, center.y + h * 0.7f, center.x, center.y + h)
            cubicTo(center.x - w, center.y + h * 0.7f, center.x - w * 1.2f, center.y - h * 0.35f, center.x, center.y - h)
            close()
        }
        drawPath(path, color)
    }
}

private fun DrawScope.drawPeachBlossom(center: Offset, radius: Float, color: Color, rotationDeg: Float) {
    drawCircle(color.copy(alpha = color.alpha * 0.20f), radius * 1.4f, center)
    rotate(degrees = rotationDeg, pivot = center) {
        for (p in 0 until 5) {
            rotate(degrees = p * 72f, pivot = center) {
                drawOval(
                    color = color,
                    topLeft = Offset(center.x - radius * 0.34f, center.y - radius * 1.05f),
                    size = Size(radius * 0.68f, radius * 0.92f),
                )
            }
        }
        drawCircle(Color(0xFFFFEE58).copy(alpha = color.alpha), radius * 0.24f, center)
    }
}

private fun DrawScope.drawBambooLeaf(center: Offset, radius: Float, color: Color, rotationDeg: Float) {
    rotate(degrees = rotationDeg, pivot = center) {
        val path = Path().apply {
            moveTo(center.x - radius, center.y)
            quadraticTo(center.x, center.y - radius * 0.55f, center.x + radius, center.y)
            quadraticTo(center.x, center.y + radius * 0.55f, center.x - radius, center.y)
            close()
        }
        drawPath(path, color)
    }
}

private fun DrawScope.drawCandySprinkle(center: Offset, radius: Float, color: Color, rotationDeg: Float) {
    rotate(degrees = rotationDeg, pivot = center) {
        drawRoundRect(
            color = color,
            topLeft = Offset(center.x - radius, center.y - radius * 0.32f),
            size = Size(radius * 2f, radius * 0.64f),
            cornerRadius = CornerRadius(radius * 0.32f),
        )
    }
}

private fun DrawScope.drawGlossyBubble(center: Offset, radius: Float, color: Color) {
    drawCircle(color.copy(alpha = color.alpha * 0.30f), radius, center)
    drawCircle(color.copy(alpha = color.alpha * 0.92f), radius, center, style = Stroke(width = 2.2f))
    drawCircle(
        Color.White.copy(alpha = color.alpha * 0.88f),
        radius * 0.24f,
        Offset(center.x - radius * 0.35f, center.y - radius * 0.35f),
    )
}

private fun DrawScope.drawDiamondShard(center: Offset, radius: Float, color: Color, rotationDeg: Float) {
    drawCircle(color.copy(alpha = color.alpha * 0.24f), radius * 1.3f, center)
    rotate(degrees = rotationDeg, pivot = center) {
        val path = Path().apply {
            moveTo(center.x, center.y - radius)
            lineTo(center.x + radius * 0.62f, center.y)
            lineTo(center.x, center.y + radius)
            lineTo(center.x - radius * 0.62f, center.y)
            close()
        }
        drawPath(path, color)
        drawCircle(Color.White.copy(alpha = color.alpha * 0.85f), radius * 0.22f, center)
    }
}

private fun DrawScope.drawSparkStreak(center: Offset, radius: Float, color: Color, angleRad: Float) {
    val dx = cos(angleRad) * radius
    val dy = sin(angleRad) * radius
    drawLine(color.copy(alpha = color.alpha * 0.35f), Offset(center.x - dx, center.y - dy), Offset(center.x + dx, center.y + dy), strokeWidth = 6.5f, cap = StrokeCap.Round)
    drawLine(color, Offset(center.x - dx, center.y - dy), Offset(center.x + dx, center.y + dy), strokeWidth = 2.8f, cap = StrokeCap.Round)
    drawCircle(Color.White.copy(alpha = color.alpha), 2.8f, Offset(center.x + dx, center.y + dy))
}

/** 公共旋转放射光芒束绘制器（按编排自由调整条数、转速、双色与亮度）。 */
private fun DrawScope.drawRadialSpokedRays(
    center: Offset,
    maxRadius: Float,
    primary: Color,
    secondary: Color,
    count: Int,
    rotDeg: Float,
    alpha: Float,
) {
    rotate(degrees = rotDeg, pivot = center) {
        for (i in 0 until count) {
            val angleDeg = i * (360f / count)
            val isEven = i % 2 == 0
            val rayLen = maxRadius * (if (isEven) 1.08f else 0.78f)
            val halfSpreadDeg = if (isEven) 7.5f else 5.0f
            val a1 = (angleDeg - halfSpreadDeg) * PI.toFloat() / 180f
            val a2 = (angleDeg + halfSpreadDeg) * PI.toFloat() / 180f
            val path = Path().apply {
                moveTo(center.x, center.y)
                lineTo(center.x + cos(a1) * rayLen, center.y + sin(a1) * rayLen)
                lineTo(center.x + cos(a2) * rayLen, center.y + sin(a2) * rayLen)
                close()
            }
            val color = if (isEven) primary else secondary
            drawPath(
                path = path,
                brush = Brush.radialGradient(
                    listOf(color.copy(alpha = alpha), color.copy(alpha = alpha * 0.28f), Color.Transparent),
                    center = center,
                    radius = rayLen,
                ),
            )
        }
    }
}

/** 海洋之心 / 心动泡泡：自底向顶漫溢巨型彩虹高光琉璃气泡群。 */
private fun DrawScope.drawBubbleColumns(
    theme: GiftThemeSpec,
    p: Float,
    t: Float,
    masterAlpha: Float,
) {
    repeat(16) { idx ->
        val cycle = ((p * 1.1f + idx * 0.09f) % 1f)
        val xFrac = 0.08f + ((idx * 17) % 86) / 100f
        val x = size.width * xFrac + sin((t * 3.2f + idx).toDouble()).toFloat() * 18.dp.toPx()
        val y = size.height * (0.98f - cycle * 0.96f)
        val r = (16f + (idx % 4) * 8f).dp.toPx() * (0.75f + 0.25f * sin((t * 4f + idx).toDouble()).toFloat())
        val c = if (idx % 3 == 0) theme.primary else if (idx % 3 == 1) theme.secondary else theme.accent
        drawGlossyBubble(Offset(x, y), r, c.copy(alpha = (sin(cycle * PI).toFloat() * 0.88f).coerceIn(0f, 1f) * masterAlpha))
    }
}

/** 爱心熊猫：左右双侧摇曳生辉翡翠青竹框幕。 */
private fun DrawScope.drawBambooSideFrames(
    theme: GiftThemeSpec,
    t: Float,
    masterAlpha: Float,
) {
    listOf(-1f, 1f).forEach { side ->
        val sway = sin((t * 2.4f + side).toDouble()).toFloat() * 14.dp.toPx()
        val baseX = if (side < 0f) size.width * 0.06f else size.width * 0.94f
        val topX = baseX - side * 12.dp.toPx() + sway
        drawLine(
            color = theme.primary.copy(alpha = 0.28f * masterAlpha),
            start = Offset(baseX, size.height * 0.92f),
            end = Offset(topX, size.height * 0.16f),
            strokeWidth = 14.dp.toPx(),
            cap = StrokeCap.Round,
        )
        drawLine(
            color = theme.glow.copy(alpha = 0.78f * masterAlpha),
            start = Offset(baseX, size.height * 0.92f),
            end = Offset(topX, size.height * 0.16f),
            strokeWidth = 5.dp.toPx(),
            cap = StrokeCap.Round,
        )
        for (node in 1..4) {
            val frac = node / 5f
            val nx = baseX + (topX - baseX) * frac
            val ny = size.height * (0.92f - 0.76f * frac)
            drawBambooLeaf(Offset(nx - side * 18.dp.toPx(), ny), 16.dp.toPx(), theme.primary.copy(alpha = 0.88f * masterAlpha), side * 32f + sway)
            drawBambooLeaf(Offset(nx - side * 10.dp.toPx(), ny + 14.dp.toPx()), 13.dp.toPx(), theme.accent.copy(alpha = 0.78f * masterAlpha), -side * 24f)
        }
    }
}

/** 浪漫玫瑰：围绕舞台舒展飘逸的绯红霓虹丝带波浪。 */
private fun DrawScope.drawRoseSilkWaves(
    theme: GiftThemeSpec,
    stageCenter: Offset,
    t: Float,
    masterAlpha: Float,
) {
    for (wave in 0 until 2) {
        val path = Path()
        val yOffset = (wave - 0.5f) * 86.dp.toPx()
        for (step in 0..24) {
            val frac = step / 24f
            val x = size.width * frac
            val y = stageCenter.y + yOffset + sin((frac * 2.5f * PI + t * 3.4f + wave * 1.8f).toDouble()).toFloat() * 48.dp.toPx()
            if (step == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        val color = if (wave == 0) theme.primary else theme.secondary
        drawPath(path, color.copy(alpha = 0.24f * masterAlpha), style = Stroke(width = 18.dp.toPx(), cap = StrokeCap.Round))
        drawPath(path, color.copy(alpha = 0.62f * masterAlpha), style = Stroke(width = 4.5.dp.toPx(), cap = StrokeCap.Round))
    }
}
