package cn.liveroom.app

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val createRoomPurple = Color(0xFF7951ED)
private val createRoomBackgrounds = listOf(
    listOf(Color(0xFF5A2AA7), Color(0xFF372268)),
    listOf(Color(0xFF162841), Color(0xFF241A37)),
    listOf(Color(0xFF2855A6), Color(0xFF17193E)),
    listOf(Color(0xFF8B5396), Color(0xFF352052)),
)

internal fun roomBackgroundBrush(index: Int): Brush =
    Brush.verticalGradient(createRoomBackgrounds[index.coerceIn(createRoomBackgrounds.indices)])

@Composable
internal fun QumiCreateRoomScreen(token: String, username: String, api: LivePlatformApi,
    starting: Boolean, onBack: () -> Unit, onBeauty: () -> Unit,
    onCreate: (RoomCreateConfig) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val metrics = rememberQumiLayoutMetrics()
    var roomType by remember { mutableStateOf("SINGLE") }
    var title by remember(username) { mutableStateOf("${username} 的直播间") }
    var welcomeText by remember { mutableStateOf("欢迎来到直播间") }
    var announcementText by remember { mutableStateOf("") }
    var paidWatching by remember { mutableStateOf(false) }
    var watchPrice by remember { mutableStateOf("10") }
    var backgroundId by remember { mutableIntStateOf(0) }
    var coverPath by remember { mutableStateOf<String?>(null) }
    var coverRevision by remember { mutableIntStateOf(0) }
    var uploading by remember { mutableStateOf(false) }
    var uploadError by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(token) { coverPath = runCatching { api.myLiveCover(token) }.getOrNull() }
    val coverPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) scope.launch {
            uploading = true
            uploadError = null
            try {
                // 客户端先缩放并压缩为标准 JPEG，既避免相册原图过大或 HEIC 格式问题，也能避开网关 1MB 请求体限制
                val bytes = withContext(Dispatchers.IO) { prepareCoverUploadBytes(context, uri) }
                coverPath = api.uploadCover(token, bytes)
                coverRevision++
            } catch (cancelled: CancellationException) { throw cancelled
            } catch (failure: Exception) { uploadError = failure.message ?: "封面上传失败" }
            finally { uploading = false }
        }
    }

    val roomTypeHint = when (roomType) {
        "MULTI" -> "多人视频同台互动，支持观众上麦"
        "VOICE" -> "纯音频连麦互动，无需开启摄像头"
        else -> "个人镜头直播，支持美颜与礼物特效"
    }

    Box(Modifier.fillMaxSize().background(LiveStyle.nightStageBrush)) {
        Column(Modifier.fillMaxSize()) {
            // 夜间统一顶栏（独立全屏弹窗，需显式适配状态栏安全区）
            QumiScreenHeader(
                title = "创建房间",
                onBack = { if (!starting) onBack() },
                dark = true,
                applyStatusBarPadding = true,
            )
            Column(
                Modifier.weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = metrics.horizontalMargin, vertical = 14.dp),
            ) {
                QumiResponsiveContainer(metrics.formMaxWidth) {
                    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                listOf("SINGLE" to "单人间", "MULTI" to "多人间", "VOICE" to "语音房").forEach { (type, label) ->
                                    val selected = roomType == type
                                    val pillShape = RoundedCornerShape(12.dp)
                                    Box(
                                        Modifier.weight(1f).height(46.dp)
                                            .clip(pillShape)
                                            .background(
                                                if (selected) LiveStyle.accentGradientBrush
                                                else Brush.horizontalGradient(listOf(LiveStyle.glassFill, LiveStyle.glassFill)),
                                            )
                                            .border(1.dp, if (selected) Color.Transparent else LiveStyle.glassBorder, pillShape)
                                            .qumiPressClickable(enabled = !starting) { roomType = type },
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(
                                            label,
                                            color = Color.White,
                                            fontSize = 15.sp,
                                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                        )
                                    }
                                }
                            }
                            Text(roomTypeHint, color = Color.White.copy(alpha = .66f), fontSize = 12.sp)
                        }

                        // 房间名称磨砂输入区
                        Column(
                            Modifier.fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(LiveStyle.glassFill)
                                .border(1.dp, LiveStyle.glassBorder, RoundedCornerShape(16.dp))
                                .padding(horizontal = 16.dp, vertical = 14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text("房间名称", color = Color.White.copy(alpha = .68f), fontSize = 12.sp)
                            BasicTextField(
                                title,
                                onValueChange = { title = it.take(80) },
                                singleLine = true,
                                cursorBrush = Brush.verticalGradient(listOf(Color.White, Color.White)),
                                textStyle = TextStyle(color = Color.White, fontSize = 21.sp, fontWeight = FontWeight.Bold),
                                modifier = Modifier.fillMaxWidth(),
                                decorationBox = { inner ->
                                    Box {
                                        if (title.isBlank()) Text("给房间起个名字", color = Color.White.copy(alpha = .45f), fontSize = 20.sp)
                                        inner()
                                    }
                                },
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("房间封面", color = Color.White.copy(alpha = .72f), fontSize = 13.sp)
                            val coverShape = RoundedCornerShape(14.dp)
                            Box(
                                Modifier.size(112.dp)
                                    .clip(coverShape)
                                    .background(LiveStyle.glassFill)
                                    .border(1.dp, LiveStyle.glassBorder, coverShape)
                                    .qumiPressClickable(enabled = !uploading && !starting) { coverPicker.launch("image/*") },
                                contentAlignment = Alignment.Center,
                            ) {
                                Image(
                                    androidx.compose.ui.res.painterResource(R.drawable.live_placeholder_1),
                                    null,
                                    Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Crop,
                                )
                                coverPath?.let { LiveCoverImage(it, revision = coverRevision) }
                                Box(
                                    Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                                        .background(Color.Black.copy(alpha = .58f)).padding(vertical = 5.dp),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(if (uploading) "上传中…" else "更换封面", color = Color.White, fontSize = 12.sp)
                                }
                                if (uploading) CircularProgressIndicator(Modifier.size(30.dp), color = Color.White)
                            }
                            uploadError?.let { Text(it, color = Color(0xFFFFC7D0), fontSize = 12.sp) }
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("欢迎语", color = Color.White.copy(alpha = .72f), fontSize = 13.sp)
                            val inputShape = RoundedCornerShape(14.dp)
                            BasicTextField(
                                welcomeText,
                                onValueChange = { welcomeText = it.take(120) },
                                singleLine = true,
                                cursorBrush = Brush.verticalGradient(listOf(Color.White, Color.White)),
                                textStyle = TextStyle(color = Color.White, fontSize = 15.sp),
                                modifier = Modifier.fillMaxWidth()
                                    .clip(inputShape)
                                    .background(LiveStyle.glassFill)
                                    .border(1.dp, LiveStyle.glassBorder, inputShape)
                                    .padding(horizontal = 14.dp, vertical = 15.dp),
                                decorationBox = { inner ->
                                    Box {
                                        if (welcomeText.isBlank()) Text("进入直播间时显示的欢迎语", color = Color.White.copy(alpha = .45f), fontSize = 15.sp)
                                        inner()
                                    }
                                },
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("房间公告", color = Color.White.copy(alpha = .72f), fontSize = 13.sp)
                            val inputShape = RoundedCornerShape(14.dp)
                            BasicTextField(
                                announcementText,
                                onValueChange = { announcementText = it.take(300) },
                                enabled = !starting,
                                cursorBrush = Brush.verticalGradient(listOf(Color.White, Color.White)),
                                textStyle = TextStyle(color = Color.White, fontSize = 15.sp, lineHeight = 22.sp),
                                modifier = Modifier.fillMaxWidth()
                                    .clip(inputShape)
                                    .background(LiveStyle.glassFill)
                                    .border(1.dp, LiveStyle.glassBorder, inputShape)
                                    .padding(14.dp),
                                decorationBox = { inner ->
                                    Box {
                                        if (announcementText.isBlank()) Text("填写本场公告，观众进入直播间时展示", color = Color.White.copy(alpha = .45f), fontSize = 14.sp)
                                        inner()
                                    }
                                },
                            )
                            Text("${announcementText.length}/300 · 可不填", color = Color.White.copy(alpha = .5f), fontSize = 12.sp)
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("房间背景", color = Color.White.copy(alpha = .72f), fontSize = 13.sp)
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                createRoomBackgrounds.forEachIndexed { index, colors ->
                                    val selected = backgroundId == index
                                    val bgShape = RoundedCornerShape(14.dp)
                                    Box(
                                        Modifier.width(96.dp).height(120.dp)
                                            .clip(bgShape)
                                            .background(Brush.verticalGradient(colors))
                                            .border(
                                                if (selected) 2.dp else 1.dp,
                                                if (selected) Color.White else LiveStyle.glassBorder,
                                                bgShape,
                                            )
                                            .qumiPressClickable { backgroundId = index },
                                        contentAlignment = Alignment.BottomCenter,
                                    ) {
                                        Text(
                                            if (selected) "已使用" else "使用背景",
                                            Modifier.padding(bottom = 10.dp)
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(if (selected) LiveStyle.accent else Color.Black.copy(alpha = .42f))
                                                .padding(horizontal = 8.dp, vertical = 3.dp),
                                            color = Color.White,
                                            fontSize = 11.sp,
                                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                        )
                                    }
                                }
                            }
                        }

                        Column(
                            Modifier.fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(LiveStyle.glassFill)
                                .border(1.dp, LiveStyle.glassBorder, RoundedCornerShape(16.dp))
                                .padding(15.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text("观看方式", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                listOf(false to "免费观看", true to "付费观看").forEach { (paid, label) ->
                                    val active = paidWatching == paid
                                    Box(
                                        Modifier.weight(1f).clip(RoundedCornerShape(10.dp))
                                            .background(if (active) createRoomPurple else Color.White.copy(alpha = .10f))
                                            .qumiPressClickable(enabled = !starting) { paidWatching = paid }
                                            .padding(vertical = 11.dp),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(label, color = Color.White, fontSize = 14.sp, fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal)
                                    }
                                }
                            }
                            if (paidWatching) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Text("本场价格", color = Color.White.copy(alpha = .82f), fontSize = 14.sp)
                                    BasicTextField(
                                        watchPrice,
                                        { value -> if (value.length <= 7 && value.all(Char::isDigit)) watchPrice = value },
                                        enabled = !starting,
                                        singleLine = true,
                                        cursorBrush = Brush.verticalGradient(listOf(Color.White, Color.White)),
                                        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
                                        textStyle = TextStyle(color = Color.White, fontSize = 17.sp),
                                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(10.dp))
                                            .background(Color.White.copy(alpha = .12f)).padding(12.dp),
                                    )
                                    Text("金币", color = Color.White, fontSize = 14.sp)
                                }
                                Text("观众可免费试看 60 秒，支付后可观看本场直播。价格在开播前确定。", color = Color.White.copy(alpha = .65f), fontSize = 12.sp)
                                if (watchPrice.toIntOrNull() !in 1..1_000_000) Text("请输入 1～1000000 金币", color = Color(0xFFFFC7D0), fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
            // 底部开播与美颜操作区，增加系统导航栏与手势条安全间距，防止遮挡
            Box(
                Modifier.fillMaxWidth()
                    .background(Color(0xFF171330).copy(alpha = .92f))
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(horizontal = metrics.horizontalMargin, vertical = 12.dp),
                contentAlignment = Alignment.Center,
            ) {
                QumiResponsiveContainer(metrics.formMaxWidth) {
                    Column(
                        Modifier.fillMaxWidth().padding(bottom = 4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Button(
                            onClick = {
                                onCreate(
                                    RoomCreateConfig(
                                        title.trim(),
                                        roomType,
                                        welcomeText.trim(),
                                        backgroundId,
                                        coverPath,
                                        if (paidWatching) watchPrice.toInt() else 0,
                                        announcementText.trim(),
                                    ),
                                )
                            },
                            enabled = title.isNotBlank() && !uploading && !starting && (!paidWatching || watchPrice.toIntOrNull() in 1..1_000_000),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = createRoomPurple),
                            contentPadding = PaddingValues(0.dp),
                        ) {
                            Text(if (starting) "正在开播…" else "创建房间", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                        }
                        if (roomType != "VOICE") {
                            TextButton(
                                onClick = onBeauty,
                                enabled = !starting,
                                modifier = Modifier.padding(top = 2.dp),
                            ) {
                                Icon(Icons.Rounded.AutoFixHigh, null, tint = Color.White, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("美颜设置", color = Color.White, fontSize = 14.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}
