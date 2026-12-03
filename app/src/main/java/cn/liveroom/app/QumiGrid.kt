package cn.liveroom.app

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** 全端统一栅格与响应式排版基准。 */
internal object QumiGrid {
    val pagePadding = PaddingValues(horizontal = 16.dp)
    val sectionGap = 16.dp
    val itemGap = 10.dp
    val rowHeight = 72.dp
    val compactRowHeight = 56.dp
}

/** 根据屏幕宽度自适应计算栅格列数、水平留白与最大居中宽度。 */
@Immutable
internal data class QumiLayoutMetrics(
    val screenWidthDp: Int,
    val isTablet: Boolean,
    val gridColumns: Int,
    val feedMaxWidth: Dp,
    val formMaxWidth: Dp,
    val horizontalMargin: Dp,
)

@Composable
internal fun rememberQumiLayoutMetrics(): QumiLayoutMetrics {
    val widthDp = LocalConfiguration.current.screenWidthDp
    return when {
        widthDp >= 840 -> QumiLayoutMetrics(widthDp, true, 4, 760.dp, 560.dp, 24.dp)
        widthDp >= 600 -> QumiLayoutMetrics(widthDp, true, 3, 660.dp, 540.dp, 20.dp)
        else -> QumiLayoutMetrics(widthDp, false, 2, Dp.Unspecified, Dp.Unspecified, 16.dp)
    }
}

/** 宽屏下居中收敛内容最大宽度，手机端保持全宽流式铺满。 */
@Composable
internal fun QumiResponsiveContainer(
    maxWidth: Dp,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        Box(
            if (maxWidth != Dp.Unspecified) Modifier.fillMaxWidth().widthIn(max = maxWidth)
            else Modifier.fillMaxWidth(),
            content = content,
        )
    }
}

/** 统一大圆角白底微描边轻卡片装饰。 */
internal fun Modifier.qumiCard(
    radius: Dp = LiveStyle.radiusLarge,
    background: Color = LiveStyle.surface,
    borderColor: Color = LiveStyle.cardBorder,
): Modifier = this
    .clip(RoundedCornerShape(radius))
    .background(background)
    .border(1.dp, borderColor, RoundedCornerShape(radius))

@Composable
internal fun QumiGridRow(
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(QumiGrid.itemGap),
        content = content,
    )
}

internal fun Modifier.qumiPageGrid(): Modifier = padding(QumiGrid.pagePadding)

/** 统一二级页与独立全屏页顶部导航栏，自动支持大屏收敛与可选状态栏安全区。 */
@Composable
internal fun QumiScreenHeader(
    title: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    dark: Boolean = false,
    applyStatusBarPadding: Boolean = false,
    showDivider: Boolean = !dark,
    onRefresh: (() -> Unit)? = null,
    trailing: (@Composable RowScope.() -> Unit)? = null,
) {
    val metrics = rememberQumiLayoutMetrics()
    val containerColor = if (dark) Color.Transparent else LiveStyle.surface
    val inkColor = if (dark) Color.White else LiveStyle.ink
    Column(
        modifier
            .fillMaxWidth()
            .background(containerColor)
            .then(if (applyStatusBarPadding) Modifier.statusBarsPadding() else Modifier),
    ) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .then(if (metrics.feedMaxWidth != Dp.Unspecified) Modifier.widthIn(max = metrics.feedMaxWidth) else Modifier)
                    .height(56.dp)
                    .padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack, modifier = Modifier.size(44.dp)) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "返回", tint = inkColor)
                }
                Text(
                    title,
                    Modifier.weight(1f),
                    color = inkColor,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.SemiBold,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (trailing != null) {
                    Row(verticalAlignment = Alignment.CenterVertically, content = trailing)
                } else if (onRefresh != null) {
                    IconButton(onClick = onRefresh, modifier = Modifier.size(44.dp)) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "刷新", tint = inkColor)
                    }
                } else {
                    Spacer(Modifier.width(44.dp))
                }
            }
        }
        if (showDivider) HorizontalDivider(color = LiveStyle.line.copy(alpha = 0.7f), thickness = 0.8.dp)
    }
}

/** 统一品牌紫下拉刷新容器。 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun QumiPullToRefreshBox(
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    val state = rememberPullToRefreshState()
    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = onRefresh,
        modifier = modifier,
        state = state,
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = state,
                isRefreshing = isRefreshing,
                modifier = Modifier.align(Alignment.TopCenter),
                containerColor = LiveStyle.surface,
                color = LiveStyle.accent,
            )
        },
        content = content,
    )
}

/** 微动扫光骨架画刷，用于卡片或列表首屏占位。 */
@Composable
internal fun rememberQumiShimmerBrush(): Brush {
    val transition = rememberInfiniteTransition(label = "qumiShimmer")
    val shift by transition.animateFloat(
        initialValue = -280f,
        targetValue = 900f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1250, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "qumiShimmerOffset",
    )
    return Brush.linearGradient(
        colors = listOf(Color(0xFFECEEF3), Color(0xFFF6F7FA), Color(0xFFECEEF3)),
        start = Offset(shift, 0f),
        end = Offset(shift + 260f, 180f),
    )
}

/** 首页视频/直播双列(多列)卡片加载骨架占位。 */
@Composable
internal fun QumiCardGridSkeleton(
    columns: Int,
    modifier: Modifier = Modifier,
    rows: Int = 2,
) {
    val brush = rememberQumiShimmerBrush()
    Column(
        modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        repeat(rows) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                repeat(columns) {
                    Box(
                        Modifier
                            .weight(1f)
                            .aspectRatio(0.76f)
                            .clip(RoundedCornerShape(LiveStyle.radiusCard))
                            .background(brush),
                    )
                }
            }
        }
    }
}

/** 动态/消息/联系人等单列内容骨架占位。 */
@Composable
internal fun QumiListSkeleton(
    modifier: Modifier = Modifier,
    count: Int = 4,
) {
    val brush = rememberQumiShimmerBrush()
    Column(
        modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        repeat(count) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .qumiCard(radius = LiveStyle.radiusCard)
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(Modifier.size(44.dp).clip(CircleShape).background(brush))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.fillMaxWidth(0.5f).height(14.dp).clip(CircleShape).background(brush))
                    Box(Modifier.fillMaxWidth(0.82f).height(12.dp).clip(CircleShape).background(brush))
                }
            }
        }
    }
}

/** 统一精致空状态/错误态引导卡，告别干瘪裸露文字。 */
@Composable
internal fun QumiStatusCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Box(modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
        Surface(
            modifier = Modifier.fillMaxWidth().widthIn(max = 360.dp),
            shape = RoundedCornerShape(LiveStyle.radiusLarge),
            color = LiveStyle.surface,
            border = BorderStroke(1.dp, LiveStyle.cardBorder),
        ) {
            Column(
                Modifier.padding(horizontal = 24.dp, vertical = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Box(
                    Modifier.size(56.dp).clip(CircleShape).background(LiveStyle.accentSoft),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, contentDescription = null, tint = LiveStyle.accent, modifier = Modifier.size(28.dp))
                }
                Text(title, color = LiveStyle.ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                Text(subtitle, color = LiveStyle.muted, fontSize = 13.sp, lineHeight = 19.sp, textAlign = TextAlign.Center)
                if (actionLabel != null && onAction != null) {
                    Button(
                        onClick = onAction,
                        modifier = Modifier.padding(top = 6.dp).height(42.dp),
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = LiveStyle.accent),
                        contentPadding = PaddingValues(horizontal = 22.dp),
                    ) {
                        Text(actionLabel, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}
