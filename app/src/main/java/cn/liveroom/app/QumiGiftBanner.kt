package cn.liveroom.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.yy.yyeva.util.EvaConstant
import com.yy.yyeva.view.EvaAnimViewV3
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

internal data class GiftSendPresentation(
    val gift: Gift,
    val senderName: String,
    val senderAvatar: String?,
    val quantity: Int = 1,
)

/**
 * 送礼综合庆祝动效：
 * 1. 所有非 YYEVA 礼物均根据礼物 ID / 名称触发专属抖音风全屏编排（火箭升空、专机告白、城堡极光、
 *    皇冠加冕、海洋幻境、雄狮闪电、多枚连环烟花、战鼓音浪等 19 种差异化演出）
 * 2. 左下角横幅采用弹性滑入、流光扫光、霓虹描边、飘升星心与连击数字弹簧跳动
 */
@Composable
internal fun QumiGiftCelebration(
    gift: Gift,
    nonce: Int,
    demo: Boolean,
    senderName: String,
    senderAvatar: String?,
    quantity: Int = 1,
    bottomPadding: Dp = 310.dp,
    onFinished: () -> Unit,
) {
    val remoteYyeva = remember(gift) { gift.yyevaSource() }
    val theme = remember(gift.id, gift.name, gift.coinPrice, gift.category) { resolveGiftChoreography(gift) }
    val (bundledAssetName, bundledDurationMs) = remember(theme.choreography) {
        bundledYyevaAssetSpec(theme.choreography)
    }

    var yyevaFailed by remember(nonce, gift.id) { mutableStateOf(false) }
    var yyevaFinished by remember(nonce, gift.id) { mutableStateOf(false) }

    val opacity = remember { Animatable(0f) }
    val entranceX = remember { Animatable(-120f) }
    val countScale = remember { Animatable(0.3f) }
    val countRotation = remember { Animatable(-18f) }

    // 连续帧时钟（秒），驱动扫光、悬浮粒子与光环平滑旋转
    var elapsedSec by remember(nonce) { mutableFloatStateOf(0f) }
    LaunchedEffect(nonce) {
        val startNanos = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            elapsedSec = ((now - startNanos) / 1_000_000_000f).coerceAtLeast(0f)
        }
    }

    LaunchedEffect(nonce) {
        opacity.snapTo(0f)
        entranceX.snapTo(-120f)
        countScale.snapTo(0.3f)
        countRotation.snapTo(-18f)
        launch { opacity.animateTo(1f, tween(220, easing = FastOutSlowInEasing)) }
        launch {
            entranceX.animateTo(
                targetValue = 0f,
                animationSpec = spring(dampingRatio = 0.62f, stiffness = Spring.StiffnessMediumLow),
            )
        }
        launch {
            countRotation.animateTo(
                targetValue = 0f,
                animationSpec = spring(dampingRatio = 0.48f, stiffness = Spring.StiffnessMedium),
            )
        }
        // 连击数字两段式弹簧爆发
        countScale.animateTo(1.42f, tween(210, easing = LinearOutSlowInEasing))
        countScale.animateTo(
            targetValue = 1f,
            animationSpec = spring(dampingRatio = 0.42f, stiffness = Spring.StiffnessMedium),
        )
        // 本地 YYEVA 播放时与视频总时长同步，异常或超时则兜底结束
        val targetMs = if (remoteYyeva == null && !yyevaFailed) bundledDurationMs else theme.durationMs
        val minHoldMs = (targetMs - 380).coerceAtLeast(1800).toLong()
        delay(minHoldMs)
        if (remoteYyeva == null && !yyevaFailed && !yyevaFinished) {
            var waitedMs = 0L
            while (!yyevaFinished && !yyevaFailed && waitedMs < 1800L) {
                delay(40L)
                waitedMs += 40L
            }
        }
        launch { entranceX.animateTo(-48f, tween(320, easing = FastOutSlowInEasing)) }
        opacity.animateTo(0f, tween(320, easing = FastOutSlowInEasing))
        onFinished()
    }

    // 不拦截任何触摸事件，保证直播间聊天和互动正常进行
    Box(Modifier.fillMaxSize()) {
        if (remoteYyeva == null) {
            if (!yyevaFailed) {
                QumiBundledYyevaLayer(
                    assetName = bundledAssetName,
                    nonce = nonce,
                    onFinished = { success ->
                        if (!success) yyevaFailed = true
                        yyevaFinished = true
                    },
                )
            }
            if (yyevaFailed) {
                QumiPremiumGiftEffect(
                    gift = gift,
                    nonce = nonce,
                    senderName = senderName,
                    quantity = quantity,
                )
            }
        }

        // 左下角流光横幅与飘升气氛粒子：全屏特效时稳妥下移至评论区顶部，彻底避开上方舞台铭牌
        val bannerBottomPadding = if (remoteYyeva == null && bottomPadding > 200.dp) {
            196.dp
        } else {
            bottomPadding
        }
        Box(
            Modifier
                .align(Alignment.BottomStart)
                .navigationBarsPadding()
                .padding(start = 14.dp, bottom = bannerBottomPadding)
                .graphicsLayer {
                    alpha = opacity.value
                    translationX = entranceX.value
                },
        ) {
            // 横幅上方飘升的小爱心与星芒气泡
            Canvas(
                Modifier
                    .width(320.dp)
                    .height(110.dp)
                    .offset(y = (-42).dp),
            ) {
                val t = elapsedSec
                repeat(12) { idx ->
                    val cycle = ((t * (0.65f + (idx % 3) * 0.18f) + idx * 0.21f) % 1f)
                    val px = size.width * (0.12f + (idx * 0.073f) % 0.78f) +
                        sin((cycle * 5f + idx).toDouble()).toFloat() * 10.dp.toPx()
                    val py = size.height * (1f - cycle)
                    val pAlpha = (sin(cycle * PI).toFloat() * 0.85f).coerceIn(0f, 1f)
                    val pSize = (4.5f + (idx % 4) * 1.8f).dp.toPx() * (0.6f + 0.4f * sin(cycle * PI).toFloat())
                    val color = when (idx % 3) {
                        0 -> theme.primary
                        1 -> theme.accent
                        else -> theme.secondary
                    }
                    if (idx % 2 == 0) {
                        drawHeartShape(Offset(px, py), pSize, color.copy(alpha = pAlpha))
                    } else {
                        drawFourPointStar(Offset(px, py), pSize, color.copy(alpha = pAlpha), rotationDeg = cycle * 120f)
                    }
                }
            }

            // 横幅主体：霓虹渐变底色 + 动态扫光 + 双层流光描边
            val shimmerProgress = ((elapsedSec * 0.85f) % 1.4f) - 0.2f
            Row(
                Modifier
                    .widthIn(max = 332.dp)
                    .fillMaxWidth(0.90f)
                    .clip(CircleShape)
                    .background(
                        Brush.horizontalGradient(
                            listOf(
                                Color(0xFF1A0F2E).copy(alpha = 0.88f),
                                theme.primary.copy(alpha = 0.56f),
                                theme.secondary.copy(alpha = 0.30f),
                                Color(0xFF1A0F2E).copy(alpha = 0.18f),
                            ),
                        ),
                    )
                    .border(
                        width = 1.6.dp,
                        brush = Brush.horizontalGradient(
                            listOf(
                                theme.accent.copy(alpha = 0.95f),
                                theme.primary.copy(alpha = 0.8f),
                                theme.secondary.copy(alpha = 0.5f),
                                Color.Transparent,
                            ),
                        ),
                        shape = CircleShape,
                    )
                    .drawWithContent {
                        drawContent()
                        // 胶囊表面斜向流光扫过效果
                        val sweepCenter = size.width * shimmerProgress
                        val sweepWidth = size.width * 0.32f
                        drawRect(
                            brush = Brush.linearGradient(
                                colors = listOf(
                                    Color.Transparent,
                                    Color.White.copy(alpha = 0.28f),
                                    theme.accent.copy(alpha = 0.22f),
                                    Color.Transparent,
                                ),
                                start = Offset(sweepCenter - sweepWidth, 0f),
                                end = Offset(sweepCenter + sweepWidth, size.height),
                            ),
                        )
                    }
                    .padding(start = 6.dp, end = 12.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // 头像外圈旋转高光环
                Box(contentAlignment = Alignment.Center) {
                    Box(
                        Modifier
                            .size(46.dp)
                            .clip(CircleShape)
                            .background(
                                Brush.sweepGradient(
                                    listOf(theme.accent, theme.primary, theme.secondary, theme.accent),
                                ),
                            ),
                    )
                    QumiUserAvatar(senderAvatar, senderName, Modifier.size(42.dp))
                }

                Column(
                    Modifier
                        .weight(1f)
                        .padding(start = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = senderName,
                        color = Color.White,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = "送出 ${gift.name}",
                        color = theme.accent,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                // 横幅右侧礼物图标带呼吸缩放与微摆
                val iconBob = sin((elapsedSec * 5.2f).toDouble()).toFloat()
                Box(
                    Modifier
                        .size(52.dp)
                        .graphicsLayer {
                            scaleX = 1f + 0.08f * iconBob
                            scaleY = 1f + 0.08f * iconBob
                            rotationZ = 6f * iconBob
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    GiftArtwork(gift, Modifier.size(48.dp), gift.name)
                }

                // 弹性暴击倍率数字
                val pulse = 1f + 0.06f * sin((elapsedSec * 9f).toDouble()).toFloat()
                Box(
                    Modifier
                        .padding(start = 4.dp)
                        .graphicsLayer {
                            scaleX = countScale.value * pulse
                            scaleY = countScale.value * pulse
                            rotationZ = countRotation.value
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    // 底层发光重影
                    Text(
                        text = "×${quantity.coerceAtLeast(1)}",
                        color = theme.primary.copy(alpha = 0.55f),
                        fontSize = 29.sp,
                        fontWeight = FontWeight.Black,
                        fontStyle = FontStyle.Italic,
                        modifier = Modifier.offset(x = 1.5.dp, y = 1.5.dp),
                    )
                    Text(
                        text = "×${quantity.coerceAtLeast(1)}",
                        color = Color(0xFFFFF3B0),
                        fontSize = 28.sp,
                        fontWeight = FontWeight.Black,
                        fontStyle = FontStyle.Italic,
                    )
                }
            }
        }
    }
}

/**
 * 纯代码抖音风全屏礼物舞台特效：
 * - 根据礼物 ID/名称匹配专属编排（火箭尾焰升空、专机彩虹告白、城堡极光喷泉、皇冠黄金雨、
 *   深海气泡焦散、雄狮雷电咆哮、连环高空烟花、战鼓声浪频谱、钻戒棱光等）
 * - 叠加全屏边缘霓虹光框、微震屏反馈、物理粒子群与悬浮铭牌
 */
@Composable
internal fun QumiPremiumGiftEffect(
    gift: Gift,
    nonce: Int,
    senderName: String = "",
    quantity: Int = 1,
) {
    val theme = remember(gift.id, gift.name, gift.coinPrice, gift.category) { resolveGiftChoreography(gift) }
    val tier = when {
        gift.coinPrice >= 3000 || theme.choreography in setOf(
            GiftChoreography.DREAM_CASTLE,
            GiftChoreography.ROYAL_CROWN,
            GiftChoreography.OCEAN_HEART,
            GiftChoreography.GOLDEN_LION_ROAR,
        ) -> 3
        gift.coinPrice >= 300 || theme.choreography in setOf(
            GiftChoreography.ROCKET_LAUNCH,
            GiftChoreography.LOVE_JET,
            GiftChoreography.GALA_FIREWORKS,
            GiftChoreography.BATTLE_DRUM_BEAT,
            GiftChoreography.DIAMOND_PROPOSAL,
            GiftChoreography.BIRTHDAY_PARTY,
            GiftChoreography.PEACH_BLOSSOM_WHIRL,
        ) -> 2
        else -> 1
    }
    val particles = remember(nonce, gift.id, gift.name) {
        buildThemedGiftParticles(nonce + gift.id.hashCode() * 31 + gift.name.hashCode(), theme)
    }

    val stageScale = remember { Animatable(0.18f) }
    val stageOpacity = remember { Animatable(0f) }
    val progress = remember { Animatable(0f) }
    val badgeSlide = remember { Animatable(36f) }

    // 连续帧时间，用于平滑旋转光束、魔法环、音浪条与呼吸浮动
    var timeSec by remember(nonce) { mutableFloatStateOf(0f) }
    // 实测全屏舞台宽度，使火箭/专机等水平飞跃位移与 Canvas 拖尾在不同屏幕宽度上精确对齐
    var stageWidthPx by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(nonce) {
        val start = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            timeSec = ((now - start) / 1_000_000_000f).coerceAtLeast(0f)
        }
    }

    LaunchedEffect(nonce) {
        stageScale.snapTo(0.18f)
        stageOpacity.snapTo(0f)
        progress.snapTo(0f)
        badgeSlide.snapTo(36f)

        val totalDurationMs = theme.durationMs
        launch { stageOpacity.animateTo(1f, tween(220, easing = FastOutSlowInEasing)) }
        launch {
            progress.animateTo(
                targetValue = 1f,
                animationSpec = tween(totalDurationMs, easing = LinearOutSlowInEasing),
            )
        }
        launch {
            badgeSlide.animateTo(
                targetValue = 0f,
                animationSpec = spring(dampingRatio = 0.58f, stiffness = Spring.StiffnessMediumLow),
            )
        }
        // 主礼物图标 Q 弹入场
        stageScale.animateTo(
            targetValue = if (tier >= 2) 1.18f else 1.08f,
            animationSpec = spring(dampingRatio = 0.44f, stiffness = Spring.StiffnessMediumLow),
        )
        stageScale.animateTo(
            targetValue = 1f,
            animationSpec = spring(dampingRatio = 0.64f, stiffness = Spring.StiffnessMedium),
        )
        delay((totalDurationMs - 720).coerceAtLeast(900).toLong())
        stageOpacity.animateTo(0f, tween(420, easing = FastOutSlowInEasing))
    }

    val masterAlpha = stageOpacity.value
    if (masterAlpha <= 0.005f) return

    val artworkPose = computeStageArtworkPose(theme, progress.value, timeSec, stageScale.value, masterAlpha)
    val shake = computeScreenShake(theme, progress.value, timeSec)
    val artworkSize = theme.artworkSizeDp.dp

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { stageWidthPx = it.width.toFloat() }
            .graphicsLayer {
                translationX = shake.xDp.dp.toPx()
                translationY = shake.yDp.dp.toPx()
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val p = progress.value
            val t = timeSec
            val stageCenter = Offset(size.width * 0.5f, size.height * STAGE_CENTER_Y_FRAC)
            val maxRadius = size.minDimension * (if (tier == 3) 0.62f else if (tier == 2) 0.52f else 0.44f)

            // 1. 全屏舞台暗角压暗、氛围幕布与边缘霓虹框（极大提升粒子与光效对比度）
            drawGiftSpecialBackground(theme, p, t, masterAlpha)

            // 2. 分礼物专属定制光环/丝带/音浪/阵纹/万花筒背光（彻底告别千篇一律双环）
            drawGiftStageAura(theme, stageCenter, maxRadius, artworkPose, p, t, masterAlpha)

            // 3. 礼物专属全屏/舞台主演出（火箭尾焰激波、专机彩虹拖尾、十连高空烟花、战鼓音浪、雄狮闪电等）
            drawGiftSpecialMidground(theme, artworkPose, p, t, masterAlpha)

            // 4. 分礼物主题高光粒子群（大尺寸玫瑰花瓣雨、五瓣桃花阵、竹叶、糖霜、气泡、晶钻、彩带等）
            drawThemedParticles(particles, p, t, masterAlpha)
        }

        // 8. 按专属编排驱动的动态主礼物图层（上移对齐 0.33h 黄金视区，完全避开下方横幅与评论）
        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    translationY = -size.height * (0.5f - STAGE_CENTER_Y_FRAC)
                },
            contentAlignment = Alignment.Center,
        ) {
            if (artworkPose.showPedestal) {
                Box(
                    modifier = Modifier.size(artworkSize + 44.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        Modifier
                            .size(artworkSize * 1.04f)
                            .graphicsLayer { alpha = masterAlpha }
                            .clip(CircleShape)
                            .background(
                                Brush.radialGradient(
                                    listOf(
                                        theme.glow.copy(alpha = 0.34f),
                                        theme.primary.copy(alpha = 0.16f),
                                        Color.Transparent,
                                    ),
                                ),
                            ),
                    )
                    Box(
                        Modifier
                            .size(artworkSize * 0.88f)
                            .graphicsLayer {
                                alpha = masterAlpha
                                rotationZ = timeSec * 18f
                            }
                            .clip(CircleShape)
                            .background(
                                Brush.radialGradient(
                                    listOf(
                                        theme.accent.copy(alpha = 0.42f),
                                        theme.primary.copy(alpha = 0.20f),
                                        Color.Transparent,
                                    ),
                                ),
                            )
                            .border(
                                width = 2.dp,
                                brush = Brush.sweepGradient(
                                    listOf(
                                        theme.accent,
                                        Color.White,
                                        theme.primary,
                                        theme.secondary,
                                        theme.accent,
                                    ),
                                ),
                                shape = CircleShape,
                            ),
                    )
                }
            }

            GiftArtwork(
                gift = gift,
                contentDescription = gift.name,
                modifier = Modifier
                    .size(artworkSize)
                    .graphicsLayer {
                        val parentWidthPx = if (stageWidthPx > 0f) stageWidthPx else 360.dp.toPx()
                        translationX = artworkPose.offsetXWidthRatio * parentWidthPx
                        translationY = artworkPose.offsetYDp.dp.toPx()
                        scaleX = artworkPose.scaleX
                        scaleY = artworkPose.scaleY
                        rotationZ = artworkPose.rotationDeg
                        alpha = artworkPose.alpha
                    },
            )

            // 舞台下方华丽流光铭牌（紧贴舞台下方且完全居于左下方横幅之上）
            val ribbonSweep = ((timeSec * 0.95f) % 1.4f) - 0.2f
            Column(
                modifier = Modifier
                    .offset(y = artworkSize * 0.49f)
                    .graphicsLayer {
                        alpha = masterAlpha
                        translationY = badgeSlide.value
                    }
                    .clip(RoundedCornerShape(22.dp))
                    .background(
                        Brush.horizontalGradient(
                            listOf(
                                Color(0xFF140826).copy(alpha = 0.92f),
                                theme.primary.copy(alpha = 0.85f),
                                theme.secondary.copy(alpha = 0.78f),
                                Color(0xFF140826).copy(alpha = 0.92f),
                            ),
                        ),
                    )
                    .border(
                        width = 1.6.dp,
                        brush = Brush.horizontalGradient(
                            listOf(theme.accent, Color.White, theme.accent),
                        ),
                        shape = RoundedCornerShape(22.dp),
                    )
                    .drawWithContent {
                        drawContent()
                        val cx = size.width * ribbonSweep
                        val w = size.width * 0.28f
                        drawRoundRect(
                            brush = Brush.linearGradient(
                                colors = listOf(
                                    Color.Transparent,
                                    Color.White.copy(alpha = 0.35f),
                                    Color.Transparent,
                                ),
                                start = Offset(cx - w, 0f),
                                end = Offset(cx + w, size.height),
                            ),
                            cornerRadius = CornerRadius(22.dp.toPx()),
                            size = Size(size.width, size.height),
                        )
                    }
                    .padding(horizontal = 16.dp, vertical = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = theme.badgeLabel,
                    color = theme.accent,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.ExtraBold,
                )
                val subText = if (senderName.isNotBlank()) {
                    "🔥 $senderName 豪送 · ${gift.name} ×${quantity.coerceAtLeast(1)} 🔥"
                } else {
                    "✨ ${gift.name} ×${quantity.coerceAtLeast(1)} · 全屏华彩 ✨"
                }
                Text(
                    text = subText,
                    color = Color.White,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

/**
 * 播放 App 内置的 Remotion 导出的 YYEVA 左彩右灰（videoMode=1）全屏透明礼物视频；
 * 使用 TextureView 叠于视频之上、Compose 礼物横幅之下，提取或解码异常时通知上层无缝回退至 Canvas 特效。
 */
@Composable
private fun QumiBundledYyevaLayer(
    assetName: String,
    nonce: Int,
    onFinished: (Boolean) -> Unit,
) {
    val context = LocalContext.current
    val latestOnFinished by rememberUpdatedState(onFinished)
    val player = remember { YyevaGiftEffectPlayer() }
    var surfaceView by remember { mutableStateOf<EvaAnimViewV3?>(null) }

    val preparedFile by produceState<Pair<Int, File?>?>(null, assetName, nonce) {
        val file = withContext(Dispatchers.IO) {
            runCatching { copyBundledYyevaAsset(context, assetName) }.getOrNull()
        }
        value = nonce to file
    }

    DisposableEffect(Unit) {
        onDispose {
            surfaceView?.let { player.detach(it) } ?: player.stop()
        }
    }

    LaunchedEffect(preparedFile, nonce) {
        val state = preparedFile ?: return@LaunchedEffect
        if (state.first != nonce) return@LaunchedEffect
        val file = state.second
        if (file == null) {
            latestOnFinished(false)
            return@LaunchedEffect
        }
        var surface = surfaceView
        var tries = 0
        while (tries < 90 && (surface == null || !surface.isAttachedToWindow || surface.width <= 0 || surface.height <= 0)) {
            delay(16L)
            surface = surfaceView
            tries++
        }
        if (surface == null || !surface.isAttachedToWindow || surface.width <= 0 || surface.height <= 0) {
            latestOnFinished(false)
            return@LaunchedEffect
        }
        player.attach(surface)
        if (surface.isRunning()) {
            player.stop()
            var stopWait = 0
            while (surface.isRunning() && stopWait < 20) {
                delay(16L)
                stopWait++
            }
        }
        // 导出脚本生成的 MP4 为左 RGB 右 Alpha（左彩右灰），对应 YYEVA 的 SPLIT_HORIZONTAL_REVERSE(3)
        val started = player.play(file, EvaConstant.VIDEO_MODE_SPLIT_HORIZONTAL_REVERSE) { success ->
            latestOnFinished(success)
        }
        if (!started) {
            latestOnFinished(false)
        }
    }

    AndroidView(
        factory = { viewContext ->
            EvaAnimViewV3(viewContext).apply {
                isClickable = false
                isFocusable = false
                isFocusableInTouchMode = false
                importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO
                setOnTouchListener { _, _ -> false }
                player.attach(this)
                surfaceView = this
            }
        },
        update = { view ->
            if (surfaceView !== view) {
                surfaceView = view
                player.attach(view)
            }
        },
        modifier = Modifier.fillMaxSize(),
        onRelease = { view ->
            view.setOnTouchListener(null)
            if (surfaceView === view) surfaceView = null
            player.detach(view)
        },
    )
}

/** 按应用版本号将 APK 内置 YYEVA MP4 原子拷贝到缓存目录，确保本地覆盖更新包后使用新版特效。 */
private fun copyBundledYyevaAsset(context: android.content.Context, assetName: String): File {
    val dir = File(context.cacheDir, "bundled_gift_effects")
    if (!dir.exists()) dir.mkdirs()
    val dest = File(dir, "${BuildConfig.VERSION_CODE}_$assetName")
    if (dest.isFile && dest.length() > 0L) return dest
    val partial = File(dir, "${dest.name}.part")
    partial.delete()
    try {
        context.assets.open("gift_effects/$assetName").use { input ->
            partial.outputStream().use { output -> input.copyTo(output) }
        }
        if (!partial.isFile || partial.length() <= 0L) error("礼物视频资源为空: $assetName")
        if (!partial.renameTo(dest) && (!dest.isFile || dest.length() <= 0L)) {
            error("无法写入礼物视频缓存: $assetName")
        }
        return dest
    } finally {
        partial.delete()
    }
}
