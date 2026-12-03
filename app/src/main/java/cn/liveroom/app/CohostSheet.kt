package cn.liveroom.app

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicNone
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.UUID

data class CohostRequest(val id: Long, val requestId: String, val liveId: Long, val userId: Long, val mode: String, val status: String,
    val username: String = "用户", val avatar: String? = null, val queuePosition: Int = 0)

/** 直播间连麦管理与观众连麦申请抽屉，采用统一深色演播室玻璃风格。 */
@Composable
fun CohostSheet(session: UserSession, liveId: Long, isHost: Boolean, api: LivePlatformApi, onDismiss: () -> Unit, onChanged: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val outbox = remember(session.id) { BusinessOutbox(context, session.id) }
    var pending by remember { mutableStateOf(runCatching { outbox.load() }) }
    var requests by remember { mutableStateOf(emptyList<CohostRequest>()) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var permissionMode by remember { mutableStateOf("AUDIO") }
    suspend fun refresh() { requests = api.cohosts(session.token, liveId) }
    fun send() {
        scope.launch {
            busy = true; error = null
            try {
                val command = pending.getOrThrow() ?: return@launch
                api.businessRequest(session.token, command.getString("path"), "POST", command.getJSONObject("body"))
                outbox.clear(); pending = Result.success(null); refresh(); onChanged()
            } catch (e: CancellationException) { throw e
            } catch (e: PlatformHttpException) {
                error = e.message
                if (e.statusCode in 400..499 && e.statusCode != 429) { outbox.clear(); pending = Result.success(null) }
            } catch (e: Exception) { error = "操作结果未确认，请用原单号核实"
            } finally { busy = false }
        }
    }
    fun submit(id: Long? = null, action: String? = null, mode: String? = null) {
        try {
            val body = JSONObject().put("request_id", UUID.randomUUID().toString())
            if (action != null) body.put("action", action)
            if (mode != null) body.put("mode", mode)
            outbox.save("/revenue/cohosts/$liveId${id?.let { "/$it" }.orEmpty()}", body)
            pending = Result.success(outbox.load()); send()
        } catch (e: Exception) { error = e.message }
    }
    val permissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        if (grants.values.all { it }) submit(mode = permissionMode) else error = "连麦需要麦克风权限，视频还需要摄像头权限"
    }
    LaunchedEffect(liveId) {
        while (true) {
            try { refresh() } catch (e: CancellationException) { throw e } catch (_: Exception) { error = "读取连麦队列失败，请稍后刷新" }
            delay(3000)
        }
    }
    val waitingCount = requests.count { it.status == "PENDING" }
    val actionEnabled = !busy && pending.isSuccess && pending.getOrNull() == null
    QumiLiveSheet(
        onDismiss = { if (!busy) onDismiss() },
        dismissEnabled = !busy,
        headerTitle = if (isHost) "连麦管理" else "申请连麦",
        headerSubtitle = if (isHost) "按申请先后排队，选择观众开始互动" else "提交后等待主播邀请，可随时取消排队",
        headerBadge = "$waitingCount 人等待",
    ) {
        error?.let { QumiLiveNoticeBanner(it) }
        if (pending.isFailure) QumiLiveNoticeBanner("本地待确认记录无法读取，暂不能发起操作")
        if (pending.getOrNull() != null) {
            QumiLiveNoticeBanner("存在待确认的连麦操作", actionLabel = "核实", actionEnabled = !busy, onAction = { send() })
        }
        if (!isHost) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CohostModeButton(
                    icon = Icons.Rounded.Mic,
                    title = "语音连麦",
                    subtitle = "仅开启麦克风互动",
                    enabled = actionEnabled,
                    modifier = Modifier.weight(1f),
                    onClick = {
                        permissionMode = "AUDIO"
                        permissions.launch(arrayOf(Manifest.permission.RECORD_AUDIO))
                    },
                )
                CohostModeButton(
                    icon = Icons.Rounded.Videocam,
                    title = "视频连麦",
                    subtitle = "同屏出镜互动",
                    enabled = actionEnabled,
                    modifier = Modifier.weight(1f),
                    onClick = {
                        permissionMode = "VIDEO"
                        permissions.launch(arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA))
                    },
                )
            }
        }
        if (requests.isEmpty()) {
            QumiLiveEmptyCard(
                icon = Icons.Rounded.MicNone,
                title = "暂无连麦申请",
                hint = if (isHost) "观众点击下方「连麦」发起申请后会在这里按顺序排队" else "点击上方卡片即可向主播发起连麦申请",
            )
        } else {
            val sorted = requests.sortedWith(
                compareBy<CohostRequest> { when (it.status) { "PENDING" -> 0; "ACCEPTED", "MUTED" -> 1; else -> 2 } }.thenBy { it.id },
            )
            LazyColumn(
                Modifier.fillMaxWidth().heightIn(max = 360.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(sorted, key = { it.id }) { request ->
                    CohostQueueCard(
                        request = request,
                        isHost = isHost,
                        actionEnabled = actionEnabled,
                        onAction = { action -> submit(request.id, action) },
                    )
                }
            }
        }
    }
}

/** 观众申请语音或视频连麦模式选择卡。 */
@Composable
private fun CohostModeButton(
    icon: ImageVector,
    title: String,
    subtitle: String,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Row(
        modifier
            .clip(RoundedCornerShape(14.dp))
            .background(QumiLivePalette.cardBg)
            .border(0.8.dp, if (enabled) QumiLivePalette.accent.copy(alpha = 0.35f) else QumiLivePalette.cardBorder, RoundedCornerShape(14.dp))
            .qumiPressClickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            Modifier.size(36.dp)
                .clip(CircleShape)
                .background(Brush.linearGradient(listOf(QumiLivePalette.accent, QumiLivePalette.accentDeep))),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, color = QumiLivePalette.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(subtitle, color = QumiLivePalette.muted, fontSize = 11.sp)
        }
    }
}

/** 单条连麦队列卡片：展示排队序号、头像、连麦模式与处置按钮。 */
@Composable
private fun CohostQueueCard(
    request: CohostRequest,
    isHost: Boolean,
    actionEnabled: Boolean,
    onAction: (String) -> Unit,
) {
    val actions = if (isHost) when (request.status) {
        "PENDING" -> listOf("ACCEPT", "REJECT")
        "ACCEPTED" -> listOf("MUTE", "REMOVE")
        "MUTED" -> listOf("UNMUTE", "REMOVE")
        else -> emptyList()
    } else if (request.status in listOf("PENDING", "ACCEPTED", "MUTED")) {
        listOf("LEAVE")
    } else {
        emptyList()
    }
    Column(
        Modifier.fillMaxWidth()
            .clip(RoundedCornerShape(15.dp))
            .background(QumiLivePalette.cardBg)
            .border(0.7.dp, QumiLivePalette.cardBorder, RoundedCornerShape(15.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(11.dp)) {
            Box(
                Modifier.size(width = 34.dp, height = 24.dp)
                    .clip(CircleShape)
                    .background(if (request.status == "PENDING") QumiLivePalette.accent.copy(alpha = 0.2f) else QumiLivePalette.emerald.copy(alpha = 0.18f)),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    if (request.status == "PENDING") "%02d".format(request.queuePosition) else "连线",
                    color = if (request.status == "PENDING") QumiLivePalette.accent else QumiLivePalette.emerald,
                    fontWeight = FontWeight.Bold,
                    fontSize = 11.sp,
                )
            }
            QumiUserAvatar(request.avatar, request.username, Modifier.size(42.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(request.username, color = QumiLivePalette.ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                Text(
                    "${if (request.mode == "VIDEO") "视频连麦" else "语音连麦"} · ${businessStatus(request.status)}",
                    color = QumiLivePalette.muted,
                    fontSize = 12.sp,
                )
            }
        }
        if (actions.isNotEmpty()) {
            Row(Modifier.align(Alignment.End), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                actions.forEach { action ->
                    val label = mapOf(
                        "ACCEPT" to "接受",
                        "REJECT" to "拒绝",
                        "MUTE" to "暂停连麦",
                        "UNMUTE" to "恢复",
                        "REMOVE" to "移除",
                        "LEAVE" to "退出",
                    )[action].orEmpty()
                    val isPrimary = action in listOf("ACCEPT", "UNMUTE")
                    val isDestructive = action in listOf("REJECT", "REMOVE", "LEAVE")
                    QumiLiveActionPill(
                        label = label,
                        enabled = actionEnabled,
                        primary = isPrimary,
                        destructive = isDestructive,
                        onClick = { onAction(action) },
                    )
                }
            }
        }
    }
}
