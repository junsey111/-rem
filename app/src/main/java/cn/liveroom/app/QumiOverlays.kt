package cn.liveroom.app

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

private val QumiOverlaySurface = LiveStyle.sheetSurface
private val QumiOverlayInk = LiveStyle.ink
private val QumiOverlayMuted = LiveStyle.muted
private val QumiOverlayPrimary = LiveStyle.accent

/** 统一大圆角底部抽屉：自动兼容宽屏最大宽度与底部手势安全区。 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun QumiModalSheet(
    onDismiss: () -> Unit,
    dismissEnabled: Boolean = true,
    containerColor: Color = QumiOverlaySurface,
    content: @Composable ColumnScope.() -> Unit,
) {
    val state = rememberModalBottomSheetState(
        skipPartiallyExpanded = true,
        confirmValueChange = { dismissEnabled || it != SheetValue.Hidden },
    )
    ModalBottomSheet(
        onDismissRequest = { if (dismissEnabled) onDismiss() },
        sheetState = state,
        containerColor = containerColor,
        tonalElevation = 0.dp,
        shape = RoundedCornerShape(topStart = LiveStyle.radiusSheet, topEnd = LiveStyle.radiusSheet),
        dragHandle = {
            Box(Modifier.fillMaxWidth().padding(top = 10.dp, bottom = 6.dp), contentAlignment = Alignment.Center) {
                Spacer(Modifier.size(width = 36.dp, height = 4.dp).background(LiveStyle.line, CircleShape))
            }
        },
    ) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Column(
                Modifier.fillMaxWidth()
                    .widthIn(max = 580.dp)
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(horizontal = 20.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                content = content,
            )
        }
    }
}

@Composable
internal fun QumiSheetTitle(title: String, subtitle: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, color = QumiOverlayInk, fontSize = 19.sp, fontWeight = FontWeight.Bold)
        subtitle?.let { Text(it, color = QumiOverlayMuted, fontSize = 13.sp, lineHeight = 19.sp) }
    }
}

@Composable
internal fun QumiConfirmSheet(
    title: String,
    message: String,
    confirmLabel: String,
    dismissLabel: String = "取消",
    busy: Boolean = false,
    destructive: Boolean = false,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit,
) {
    QumiModalSheet(onDismiss = onDismiss, dismissEnabled = !busy) {
        QumiSheetTitle(title, message)
        HorizontalDivider(color = LiveStyle.line)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(
                onClick = onDismiss,
                enabled = !busy,
                modifier = Modifier.weight(1f).height(46.dp),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, LiveStyle.line),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = LiveStyle.inkSecondary),
            ) { Text(dismissLabel, fontSize = 15.sp, fontWeight = FontWeight.Medium) }
            Button(
                onClick = onConfirm,
                enabled = !busy,
                modifier = Modifier.weight(1f).height(46.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (destructive) LiveStyle.live else QumiOverlayPrimary,
                ),
            ) { Text(if (busy) "处理中…" else confirmLabel, fontSize = 15.sp, fontWeight = FontWeight.SemiBold) }
        }
    }
}

@Composable
internal fun QumiInfoSheet(
    title: String,
    message: String,
    confirmLabel: String = "知道了",
    onDismiss: () -> Unit,
) {
    QumiModalSheet(onDismiss = onDismiss) {
        QumiSheetTitle(title, message)
        HorizontalDivider(color = LiveStyle.line)
        Button(
            onClick = onDismiss,
            modifier = Modifier.fillMaxWidth().height(46.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(containerColor = QumiOverlayPrimary),
        ) { Text(confirmLabel, fontSize = 15.sp, fontWeight = FontWeight.SemiBold) }
    }
}

/** 统一居中圆角弹窗，替换全端零散的原生 Material AlertDialog。 */
@Composable
internal fun QumiDialog(
    title: String,
    onDismiss: () -> Unit,
    dismissEnabled: Boolean = true,
    message: String? = null,
    confirmLabel: String = "知道了",
    confirmEnabled: Boolean = true,
    destructive: Boolean = false,
    onConfirm: (() -> Unit)? = null,
    dismissLabel: String? = null,
    body: (@Composable ColumnScope.() -> Unit)? = null,
) {
    Dialog(
        onDismissRequest = { if (dismissEnabled) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp).widthIn(max = 400.dp),
            shape = RoundedCornerShape(LiveStyle.radiusDialog),
            color = LiveStyle.dialogSurface,
            border = BorderStroke(1.dp, LiveStyle.cardBorder),
            shadowElevation = 16.dp,
        ) {
            Column(
                Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text(title, color = LiveStyle.ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                message?.let { Text(it, color = LiveStyle.muted, fontSize = 14.sp, lineHeight = 21.sp) }
                body?.invoke(this)
                Row(
                    Modifier.fillMaxWidth().padding(top = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (dismissLabel != null) {
                        OutlinedButton(
                            onClick = onDismiss,
                            enabled = dismissEnabled,
                            modifier = Modifier.weight(1f).height(44.dp),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, LiveStyle.line),
                            contentPadding = PaddingValues(horizontal = 12.dp),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = LiveStyle.inkSecondary),
                        ) { Text(dismissLabel, fontSize = 14.sp, fontWeight = FontWeight.Medium) }
                    }
                    Button(
                        onClick = { onConfirm?.invoke() ?: onDismiss() },
                        enabled = confirmEnabled,
                        modifier = Modifier.weight(1f).height(44.dp),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (destructive) LiveStyle.live else LiveStyle.accent,
                        ),
                    ) { Text(confirmLabel, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }
                }
            }
        }
    }
}

/** 直播间深色演播室浮层视觉色板：与全屏直播画面及礼物面板保持一致。 */
internal object QumiLivePalette {
    val sheetTop = Color(0xFF232433)
    val sheetBottom = Color(0xFF161722)
    val cardBg = Color(0xFF28293A)
    val cardBgElevated = Color(0xFF322E4A)
    val cardBorder = Color.White.copy(alpha = 0.09f)
    val sheetBorder = Color.White.copy(alpha = 0.14f)
    val divider = Color.White.copy(alpha = 0.08f)
    val ink = Color(0xFFF6F5FC)
    val muted = Color(0xFFA09DB6)
    val subtle = Color(0xFF7B7892)
    val accent = Color(0xFF9C72FF)
    val accentDeep = Color(0xFF6B42E8)
    val gold = Color(0xFFF3C667)
    val emerald = Color(0xFF2FD2AD)
    val coral = Color(0xFFFF7588)
    val dangerBg = Color(0xFF3A1E28)
    val ghostBg = Color(0xFF2F3144)
    val headerBrush = Brush.verticalGradient(listOf(sheetTop, sheetBottom))
    val primaryGradient = Brush.horizontalGradient(listOf(accent, accentDeep))
    val dangerGradient = Brush.horizontalGradient(listOf(Color(0xFFFF5E73), Color(0xFFD6334C)))
}

/**
 * 直播间统一全宽深色玻璃底栏抽屉，替代默认白底 Material ModalBottomSheet，
 * 避免宽屏下居中窄弹窗和原生灰色拖拽条破坏直播沉浸感。
 */
@Composable
internal fun QumiLiveSheet(
    onDismiss: () -> Unit,
    dismissEnabled: Boolean = true,
    headerTitle: String? = null,
    headerSubtitle: String? = null,
    headerBadge: String? = null,
    useResponsiveContainer: Boolean = true,
    contentPadding: PaddingValues = PaddingValues(start = 20.dp, top = 16.dp, end = 20.dp, bottom = 22.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) { progress.animateTo(1f, tween(200)) }
    val metrics = rememberQumiLayoutMetrics()
    val shape = RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp)
    BackHandler(enabled = dismissEnabled, onBack = onDismiss)
    Box(
        Modifier.fillMaxSize()
            .background(Color.Black.copy(alpha = 0.56f * progress.value))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) { if (dismissEnabled) onDismiss() },
    ) {
        Column(
            Modifier.align(Alignment.BottomCenter)
                .fillMaxWidth()
                .graphicsLayer {
                    val p = progress.value
                    alpha = p
                    translationY = (1f - p) * 64f
                }
                .clip(shape)
                .background(QumiLivePalette.headerBrush)
                .border(0.8.dp, QumiLivePalette.sheetBorder, shape)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                ) {}
                .navigationBarsPadding()
                .imePadding(),
        ) {
            val body: @Composable ColumnScope.() -> Unit = {
                if (headerTitle != null) {
                    Column(Modifier.fillMaxWidth().padding(contentPadding)) {
                        QumiLiveSheetHeader(
                            title = headerTitle,
                            subtitle = headerSubtitle,
                            badge = headerBadge,
                            dismissEnabled = dismissEnabled,
                            onDismiss = onDismiss,
                        )
                        Spacer(Modifier.height(12.dp))
                        HorizontalDivider(color = QumiLivePalette.divider)
                        Spacer(Modifier.height(14.dp))
                        Column(
                            Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            content = content,
                        )
                    }
                } else {
                    Column(
                        Modifier.fillMaxWidth().padding(contentPadding),
                        content = content,
                    )
                }
            }
            if (useResponsiveContainer) {
                QumiResponsiveContainer(metrics.feedMaxWidth) {
                    Column(Modifier.fillMaxWidth(), content = body)
                }
            } else {
                Column(Modifier.fillMaxWidth(), content = body)
            }
        }
    }
}

/** 直播间深色抽屉头部：渐变竖条标识 + 标题 + 状态胶囊 + 圆形玻璃关闭按钮。 */
@Composable
internal fun QumiLiveSheetHeader(
    title: String,
    subtitle: String? = null,
    badge: String? = null,
    dismissEnabled: Boolean = true,
    onDismiss: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(width = 4.dp, height = 18.dp)
                    .clip(CircleShape)
                    .background(Brush.verticalGradient(listOf(QumiLivePalette.accent, Color(0xFF53E2C5)))),
            )
            Spacer(Modifier.width(9.dp))
            Text(title, color = QumiLivePalette.ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            if (!badge.isNullOrBlank()) {
                Spacer(Modifier.width(9.dp))
                Text(
                    badge,
                    color = QumiLivePalette.gold,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.clip(CircleShape)
                        .background(QumiLivePalette.gold.copy(alpha = 0.16f))
                        .border(0.7.dp, QumiLivePalette.gold.copy(alpha = 0.32f), CircleShape)
                        .padding(horizontal = 9.dp, vertical = 3.dp),
                )
            }
            Spacer(Modifier.weight(1f))
            Box(
                Modifier.size(32.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.08f))
                    .border(0.6.dp, Color.White.copy(alpha = 0.12f), CircleShape)
                    .qumiPressClickable(enabled = dismissEnabled, onClickLabel = "关闭", onClick = onDismiss),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Rounded.Close, contentDescription = "关闭", tint = Color(0xFFC5C2D8), modifier = Modifier.size(17.dp))
            }
        }
        if (!subtitle.isNullOrBlank()) {
            Text(subtitle, color = QumiLivePalette.muted, fontSize = 12.sp, modifier = Modifier.padding(start = 13.dp))
        }
    }
}

/** 自定义渐变选中胶囊，替代原生 Material FilterChip。 */
@Composable
internal fun QumiLiveChoicePill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Text(
        label,
        modifier = modifier
            .clip(CircleShape)
            .background(
                if (selected) QumiLivePalette.primaryGradient
                else Brush.horizontalGradient(listOf(QumiLivePalette.cardBg, QumiLivePalette.cardBg)),
            )
            .border(
                width = if (selected) 1.dp else 0.7.dp,
                color = if (selected) Color.White.copy(alpha = 0.28f) else QumiLivePalette.cardBorder,
                shape = CircleShape,
            )
            .qumiPressClickable(onClick = onClick)
            .padding(horizontal = 15.dp, vertical = 8.dp),
        color = if (selected) Color.White else QumiLivePalette.muted,
        fontSize = 13.sp,
        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
    )
}

/** 直播间高对比操作胶囊按钮，支持主渐变、警示渐变与深色玻璃次级按钮。 */
@Composable
internal fun QumiLiveActionPill(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    primary: Boolean = true,
    destructive: Boolean = false,
) {
    val brush = when {
        !enabled -> Brush.horizontalGradient(listOf(Color(0xFF333447), Color(0xFF333447)))
        destructive -> QumiLivePalette.dangerGradient
        primary -> QumiLivePalette.primaryGradient
        else -> Brush.horizontalGradient(listOf(QumiLivePalette.ghostBg, QumiLivePalette.ghostBg))
    }
    val border = when {
        !enabled -> Color.White.copy(alpha = 0.08f)
        primary || destructive -> Color.White.copy(alpha = 0.22f)
        else -> Color.White.copy(alpha = 0.14f)
    }
    val textColor = when {
        !enabled -> Color(0xFF8C89A3)
        destructive && !primary -> QumiLivePalette.coral
        primary || destructive -> Color.White
        else -> QumiLivePalette.ink
    }
    Box(
        modifier
            .clip(CircleShape)
            .background(brush)
            .border(0.8.dp, border, CircleShape)
            .qumiPressClickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, color = textColor, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
}

/** 直播间深色抽屉空状态展示卡，替代裸文本提示。 */
@Composable
internal fun QumiLiveEmptyCard(
    icon: ImageVector,
    title: String,
    hint: String,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier.fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0xFF1D1E2B))
            .border(0.7.dp, QumiLivePalette.cardBorder, RoundedCornerShape(16.dp))
            .padding(horizontal = 18.dp, vertical = 22.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(
            Modifier.size(44.dp)
                .clip(CircleShape)
                .background(QumiLivePalette.accent.copy(alpha = 0.14f))
                .border(0.8.dp, QumiLivePalette.accent.copy(alpha = 0.28f), CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, contentDescription = null, tint = QumiLivePalette.accent, modifier = Modifier.size(22.dp))
        }
        Text(title, color = QumiLivePalette.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
        Text(hint, color = QumiLivePalette.muted, fontSize = 12.sp, lineHeight = 18.sp, textAlign = TextAlign.Center)
    }
}

/** 直播间深色提示横幅：用于显示报错或待核实单据。 */
@Composable
internal fun QumiLiveNoticeBanner(
    text: String,
    actionLabel: String? = null,
    actionEnabled: Boolean = true,
    onAction: (() -> Unit)? = null,
) {
    Row(
        Modifier.fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(QumiLivePalette.dangerBg)
            .border(0.8.dp, QumiLivePalette.coral.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(text, color = Color(0xFFFFCBD2), fontSize = 12.sp, lineHeight = 17.sp, modifier = Modifier.weight(1f))
        if (!actionLabel.isNullOrBlank() && onAction != null) {
            QumiLiveActionPill(actionLabel, onClick = onAction, enabled = actionEnabled, primary = false)
        }
    }
}
