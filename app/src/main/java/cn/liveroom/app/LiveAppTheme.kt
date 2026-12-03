package cn.liveroom.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.FocusInteraction
import androidx.compose.foundation.interaction.HoverInteraction
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.material.ripple.RippleAlpha
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LocalRippleConfiguration
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RippleConfiguration
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import kotlinx.coroutines.launch

/** 全局统一主题容器：为全端所有点击交互注入柔和按压高亮与品牌紫微波纹。 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun LiveAppTheme(colorScheme: ColorScheme = LiveStyle.colors, content: @Composable () -> Unit) {
    val darkTheme = colorScheme.surface.luminance() < 0.4f
    val rippleConfig = remember(darkTheme, colorScheme.primary) {
        RippleConfiguration(
            color = if (darkTheme) Color.White else colorScheme.primary,
            rippleAlpha = RippleAlpha(
                draggedAlpha = 0.08f,
                focusedAlpha = 0.08f,
                hoveredAlpha = 0.06f,
                pressedAlpha = 0.12f,
            ),
        )
    }
    val softIndication = remember(darkTheme) {
        SoftTapIndication(if (darkTheme) Color.White else LiveStyle.accent)
    }
    MaterialTheme(colorScheme = colorScheme, shapes = LiveStyle.shapes) {
        CompositionLocalProvider(
            LocalIndication provides softIndication,
            LocalRippleConfiguration provides rippleConfig,
            content = content,
        )
    }
}

/** 卡片与胶囊按钮专用微缩放点击反馈，按压时轻柔回缩至 0.975 倍。 */
internal fun Modifier.qumiPressClickable(
    enabled: Boolean = true,
    onClickLabel: String? = null,
    pressedScale: Float = 0.975f,
    onClick: () -> Unit,
): Modifier = composed {
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled) pressedScale else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow, dampingRatio = Spring.DampingRatioNoBouncy),
        label = "qumiPressScale",
    )
    this
        .graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
        .clickable(
            interactionSource = interactionSource,
            indication = LocalIndication.current,
            enabled = enabled,
            onClickLabel = onClickLabel,
            onClick = onClick,
        )
}

/** 自定义柔和按压高亮指示器，替代生硬黑灰水波纹和死板无反馈，保留轻透手感。 */
private data class SoftTapIndication(private val tint: Color) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode =
        object : Modifier.Node(), DrawModifierNode {
            private val highlightAlpha = Animatable(0f)

            override fun onAttach() {
                coroutineScope.launch {
                    var pressed = false
                    var hovered = false
                    var focused = false
                    interactionSource.interactions.collect { interaction ->
                        when (interaction) {
                            is PressInteraction.Press -> pressed = true
                            is PressInteraction.Release, is PressInteraction.Cancel -> pressed = false
                            is HoverInteraction.Enter -> hovered = true
                            is HoverInteraction.Exit -> hovered = false
                            is FocusInteraction.Focus -> focused = true
                            is FocusInteraction.Unfocus -> focused = false
                        }
                        val target = when {
                            pressed -> 0.11f
                            hovered || focused -> 0.05f
                            else -> 0f
                        }
                        launch {
                            highlightAlpha.animateTo(target, tween(if (pressed) 70 else 160))
                        }
                    }
                }
            }

            override fun ContentDrawScope.draw() {
                drawContent()
                val alpha = highlightAlpha.value
                if (alpha > 0.001f) {
                    drawRect(color = tint.copy(alpha = alpha))
                }
            }
        }
}
