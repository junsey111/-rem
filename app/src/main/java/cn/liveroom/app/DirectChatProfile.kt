package cn.liveroom.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Kept above the conversation so opening and closing a profile preserves the chat. */
@Composable
internal fun DirectChatProfile(token: String, userId: Long, ownId: Long, name: String, onBack: () -> Unit,
    onMessage: ((String, String) -> Unit)? = null) {
    var blockConfirm by remember(userId) { mutableStateOf(false) }
    var busy by remember(userId) { mutableStateOf(false) }
    var error by remember(userId) { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    Dialog(onDismissRequest = onBack, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        QumiPublicProfileScreen(token, userId, ownId, name, onBack = onBack,
            onMessage = { id, username -> onBack(); onMessage?.invoke(id, username) }, onBlock = { blockConfirm = true })
        if (blockConfirm) AlertDialog(onDismissRequest = { if (!busy) blockConfirm = false },
            title = { Text("屏蔽 $name？") }, text = { Text(error ?: "该用户会加入黑名单，可在设置中解除屏蔽。") },
            confirmButton = { TextButton(enabled = !busy, onClick = {
                scope.launch {
                    busy = true; error = null
                    try { LivePlatformApi().setBlocked(token, userId, true); blockConfirm = false; onBack() }
                    catch (cancelled: CancellationException) { throw cancelled }
                    catch (failure: Exception) { error = failure.message ?: "暂时无法屏蔽，请重试" }
                    finally { busy = false }
                }
            }) { Text(if (busy) "处理中…" else "屏蔽") } },
            dismissButton = { TextButton(enabled = !busy, onClick = { blockConfirm = false }) { Text("取消") } })
    }
}

/** 服务端未预设演示账号时使用的本地演示主播主页，避免进入主播主页出现报错白屏。 */
@Composable
internal fun DemoHostProfileScreen(
    profile: DemoProfile,
    followed: Boolean? = null,
    onToggleFollow: (() -> Unit)? = null,
    onMessage: (() -> Unit)? = null,
    onBack: () -> Unit,
) {
    val metrics = rememberQumiLayoutMetrics()
    val intro = profile.title.takeIf { it.isNotBlank() }?.let { "【演示账号】$it，欢迎来听歌、聊天～" }
        ?: "【演示账号】欢迎来到我的直播间～"
    Column(Modifier.fillMaxSize().background(LiveStyle.canvas)) {
        QumiScreenHeader(title = profile.name, onBack = onBack)
        QumiResponsiveContainer(metrics.feedMaxWidth, modifier = Modifier.weight(1f)) {
            Column(Modifier.fillMaxSize().background(Color.White)) {
                // 主体区可滚动，防止小屏手机底部关注与私信按钮被截断
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                    Box(Modifier.fillMaxWidth().height(216.dp).background(Brush.verticalGradient(listOf(LiveStyle.liveSoft, LiveStyle.goldSoft, Color.White)))) {
                        Image(painterResource(R.drawable.qumi_profile_cover), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        Box(Modifier.fillMaxSize().background(Color.White.copy(alpha = .2f)))
                        Image(
                            painter = painterResource(profile.poster),
                            contentDescription = "${profile.name} 的头像",
                            modifier = Modifier.align(Alignment.BottomStart).padding(start = 22.dp, bottom = 16.dp).size(82.dp).clip(CircleShape),
                            contentScale = ContentScale.Crop,
                        )
                    }
                    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 15.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                        Text(profile.name, color = LiveStyle.ink, fontSize = 24.sp, fontWeight = FontWeight.SemiBold)
                        Text("ID ${profile.publicId}", color = LiveStyle.muted, fontSize = 13.sp)
                        Text(intro, color = Color(0xFF4C5366), fontSize = 14.sp, lineHeight = 20.sp)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("♀ 24岁", Modifier.clip(RoundedCornerShape(10.dp)).background(Color(0xFFFCE7F3)).padding(8.dp, 3.dp), color = Color(0xFFE767AA), fontSize = 12.sp)
                            Image(painterResource(qumiLevelBadge(3)), "3级勋章", Modifier.size(24.dp))
                            Text("LV.3 · 演示主播", color = QumiPurple, fontSize = 12.sp)
                        }
                    }
                    HorizontalDivider(color = LiveStyle.line)
                    Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("个人介绍", color = LiveStyle.ink, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        Text(profile.welcome.ifBlank { intro }, color = LiveStyle.muted, fontSize = 14.sp, lineHeight = 21.sp)
                        Text("演示主播资料用于本地功能体验与交互预览。", color = Color(0xFF999BA4), fontSize = 12.sp)
                    }
                }
                if (onToggleFollow != null || onMessage != null) {
                    HorizontalDivider(color = LiveStyle.line)
                    Row(
                        Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 20.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        if (onToggleFollow != null && followed != null) {
                            OutlinedButton(
                                onClick = onToggleFollow,
                                modifier = Modifier.weight(1f).height(46.dp),
                                shape = RoundedCornerShape(23.dp),
                            ) {
                                Text(if (followed) "已关注" else "+ 关注", color = QumiPurple, fontWeight = FontWeight.Medium)
                            }
                        }
                        if (onMessage != null) {
                            Button(
                                onClick = onMessage,
                                modifier = Modifier.weight(1f).height(46.dp),
                                shape = RoundedCornerShape(23.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = QumiPurple, contentColor = Color.White),
                            ) {
                                Text("发私信", fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }
            }
        }
    }
}
