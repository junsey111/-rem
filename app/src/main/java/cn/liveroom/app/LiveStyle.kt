package cn.liveroom.app

import androidx.compose.material3.Shapes
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.unit.dp

/** 全端统一视觉风格 Token：清透浅色社交主调 + 沉浸深紫夜色媒体场景。 */
internal object LiveStyle {
    val canvas = Color(0xFFF5F6F8)
    val surface = Color.White
    val raised = Color(0xFFEEF1F3)
    val line = Color(0xFFE6E9EF)
    val cardBorder = Color(0xFFEBEFF5)
    val ink = Color(0xFF171A20)
    val inkSecondary = Color(0xFF3E4452)
    val muted = Color(0xFF6B7382)
    val subtle = Color(0xFF9BA2B0)
    val live = Color(0xFFE94755)
    val liveSoft = Color(0xFFFFE9EC)
    val accent = Color(0xFF7044D8)
    val accentBright = Color(0xFF8C63F6)
    val accentSoft = Color(0xFFF1ECFF)
    val dialogSurface = Color(0xFFFDFCFF)
    val sheetSurface = Color.White
    val teal = Color(0xFF087F78)
    val tealSoft = Color(0xFFE5F4F1)
    val gold = Color(0xFFA96B13)
    val goldSoft = Color(0xFFFFF2D9)

    // 深色沉浸场景（登录、创建房间、直播间内）专属色板
    val stage = Color(0xFF14191D)
    val stageSurface = Color(0xFF22282C)
    val nightTop = Color(0xFF15102E)
    val nightMid = Color(0xFF251B4D)
    val nightBottom = Color(0xFF121024)
    val glassFill = Color(0x22FFFFFF)
    val glassFillStrong = Color(0x33FFFFFF)
    val glassBorder = Color(0x28FFFFFF)

    // 统一卡片与弹窗圆角梯度（16~24dp 现代圆润质感）
    val radiusSmall = 10.dp
    val radiusCard = 16.dp
    val radiusLarge = 18.dp
    val radiusSheet = 24.dp
    val radiusDialog = 22.dp

    /** 浅色页顶部极光紫蓝晕染渐变 */
    val headerAuroraBrush: Brush
        get() = Brush.verticalGradient(
            listOf(Color(0xFFE8E2FF), Color(0xFFE5EEFF), canvas.copy(alpha = 0f)),
        )

    /** 品牌紫渐变胶囊按钮画刷 */
    val accentGradientBrush: Brush
        get() = Brush.horizontalGradient(listOf(accentBright, accent))

    /** 沉浸深紫夜景背景画刷 */
    val nightStageBrush: Brush
        get() = Brush.verticalGradient(listOf(nightTop, nightMid, nightBottom))

    val colors = lightColorScheme(
        primary = accent,
        onPrimary = Color.White,
        primaryContainer = accentSoft,
        onPrimaryContainer = ink,
        secondary = teal,
        onSecondary = Color.White,
        secondaryContainer = tealSoft,
        onSecondaryContainer = ink,
        tertiary = gold,
        background = canvas,
        onBackground = ink,
        surface = surface,
        onSurface = ink,
        surfaceContainerLow = sheetSurface,
        surfaceContainerHigh = dialogSurface,
        surfaceVariant = raised,
        onSurfaceVariant = muted,
        outline = line,
    )

    val shapes = Shapes(
        extraSmall = RoundedCornerShape(6.dp),
        small = RoundedCornerShape(10.dp),
        medium = RoundedCornerShape(14.dp),
        large = RoundedCornerShape(18.dp),
        extraLarge = RoundedCornerShape(22.dp),
    )
}
