package cn.liveroom.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.UUID

/** 直播间底部全宽深色公屏发言栏：自绘玻璃胶囊输入区，避免原生白底弹窗与按钮反白问题。 */
@Composable
fun RoomChatSheet(session: UserSession, api: LivePlatformApi, roomId: String, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val outbox = remember(session.id) { BusinessOutbox(context, session.id) }
    var pending by remember { mutableStateOf(runCatching { outbox.load() }) }
    var messages by remember { mutableStateOf(emptyList<JSONObject>()) }
    var text by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var before by remember { mutableStateOf("") }
    var inputFocused by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    val metrics = rememberQumiLayoutMetrics()

    val keyboardController = LocalSoftwareKeyboardController.current

    // 等待当前窗口完成首帧排版后再请求焦点并拉起输入法，避免布局未稳时软键盘动画被系统取消
    LaunchedEffect(Unit) {
        withFrameNanos { }
        runCatching { focus.requestFocus() }
        keyboardController?.show()
    }
    suspend fun load() {
        val result = api.businessRequest(session.token, "/rooms/$roomId/messages")
        val array = result.getJSONArray("messages")
        messages = (0 until array.length()).map { array.getJSONObject(it) }.reversed()
        before = result.optString("next_before").takeUnless { it == "null" }.orEmpty()
    }
    fun send() {
        scope.launch {
            busy = true; error = null
            try {
                val command = pending.getOrThrow() ?: return@launch
                api.businessRequest(session.token, command.getString("path"), "POST", command.getJSONObject("body"))
                outbox.clear(); pending = Result.success(null); text = ""; load()
            } catch (e: CancellationException) {
                throw e
            } catch (e: PlatformHttpException) {
                error = e.message
                if (e.statusCode in 400..499 && e.statusCode != 429) {
                    outbox.clear(); pending = Result.success(null)
                }
            } catch (_: Exception) {
                error = "消息结果未确认，请用原单号核实"
            } finally {
                busy = false
            }
        }
    }
    val hasPending = pending.getOrNull() != null
    val canSend = !busy && pending.isSuccess && (hasPending || text.isNotBlank())
    fun submitMessage() {
        if (!canSend) return
        if (hasPending) {
            send()
        } else {
            try {
                outbox.save("/rooms/$roomId/messages", JSONObject().put("request_id", UUID.randomUUID().toString()).put("text", text))
                pending = Result.success(outbox.load())
                send()
            } catch (e: Exception) {
                error = e.message
            }
        }
    }

    LaunchedEffect(roomId) {
        while (true) {
            try { load() } catch (e: CancellationException) { throw e } catch (_: Exception) { error = "消息暂时无法加载" }
            delay(3000)
        }
    }

    BackHandler(enabled = !busy, onBack = onDismiss)
    val shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp)
    Box(
        Modifier.fillMaxSize()
            .background(Color.Black.copy(alpha = 0.42f))
            // 内联全屏浮层承载发言栏，避免新建 Dialog 窗口切换焦点及软键盘动画取消导致瞬间消失
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                enabled = !busy,
                onClick = onDismiss,
            )
            .draggable(state = rememberDraggableState { }, orientation = Orientation.Vertical)
            .imePadding()
            .navigationBarsPadding(),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            Modifier.fillMaxWidth()
                .clip(shape)
                .background(QumiLivePalette.headerBrush)
                .border(0.8.dp, QumiLivePalette.sheetBorder, shape)
                // 拦截底栏内部非控件区域的点击，避免穿透到背板误关闭输入栏
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = {},
                ),
        ) {
            QumiResponsiveContainer(metrics.feedMaxWidth) {
                Column(
                    Modifier.fillMaxWidth().padding(start = 18.dp, top = 14.dp, end = 18.dp, bottom = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(7.dp).clip(CircleShape).background(QumiLivePalette.accent))
                        Spacer(Modifier.width(7.dp))
                        Text("说点什么", color = QumiLivePalette.ink, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(8.dp))
                        Text("发送后展示在直播公屏", color = QumiLivePalette.muted, fontSize = 12.sp)
                        Spacer(Modifier.weight(1f))
                        Text("${text.length}/500", color = QumiLivePalette.subtle, fontSize = 11.sp)
                        Spacer(Modifier.width(8.dp))
                        Box(
                            Modifier.size(28.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.08f))
                                .qumiPressClickable(enabled = !busy, onClickLabel = "关闭发言", onClick = onDismiss),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.Rounded.Close, contentDescription = "关闭发言", tint = Color(0xFFC5C2D8), modifier = Modifier.size(15.dp))
                        }
                    }
                    error?.let { QumiLiveNoticeBanner(it) }
                    if (pending.isFailure) QumiLiveNoticeBanner("本地待发送消息记录异常，暂无法发送")
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        BasicTextField(
                            value = text,
                            onValueChange = { if (it.length <= 500) text = it },
                            enabled = !busy,
                            maxLines = 3,
                            textStyle = TextStyle(color = QumiLivePalette.ink, fontSize = 14.sp, lineHeight = 20.sp),
                            cursorBrush = SolidColor(QumiLivePalette.accent),
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                            keyboardActions = KeyboardActions(onSend = { submitMessage() }),
                            modifier = Modifier.weight(1f)
                                .heightIn(min = 44.dp)
                                .focusRequester(focus)
                                .onFocusChanged { inputFocused = it.isFocused },
                            decorationBox = { innerTextField ->
                                Box(
                                    Modifier.fillMaxWidth()
                                        .heightIn(min = 44.dp)
                                        .clip(RoundedCornerShape(22.dp))
                                        .background(Color(0xFF2C2D3E))
                                        .border(
                                            width = 1.dp,
                                            color = if (inputFocused || text.isNotEmpty()) QumiLivePalette.accent.copy(alpha = 0.75f)
                                            else QumiLivePalette.cardBorder,
                                            shape = RoundedCornerShape(22.dp),
                                        )
                                        .padding(horizontal = 16.dp, vertical = 11.dp),
                                    contentAlignment = Alignment.CenterStart,
                                ) {
                                    if (text.isEmpty()) {
                                        Text("和主播聊一聊…", color = Color(0xFF8C89A3), fontSize = 14.sp)
                                    }
                                    innerTextField()
                                }
                            },
                        )
                        QumiLiveActionPill(
                            label = if (busy) "发送中" else if (hasPending) "核实" else "发送",
                            enabled = canSend,
                            primary = true,
                            onClick = { submitMessage() },
                        )
                    }
                }
            }
        }
    }
}
