package cn.liveroom.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CardGiftcard
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

private data class RoomRankPerson(val id: Long, val person: LiveHeaderPerson, val coins: Long)
private suspend fun roomRankPeople(token: String, roomId: String, period: String, limit: Int): List<RoomRankPerson> {
    val api = LivePlatformApi()
    val rows = api.businessRequest(token, "/revenue/lives/$roomId/contributors?limit=$limit&period=$period").getJSONArray("contributors")
    return (0 until rows.length()).map { index ->
        val row = rows.getJSONObject(index)
        val id = row.getLong("viewer_id")
        val user = api.searchUsers(token, id.toString()).firstOrNull { it.id == id }
        RoomRankPerson(id, LiveHeaderPerson(user?.username ?: "用户", user?.avatar), row.getLong("coins"))
    }
}

@Composable
@Suppress("ProduceStateDoesNotAssignValue") // The polling loop explicitly assigns value.
internal fun rememberRoomLeaders(token: String, roomId: String): State<List<LiveHeaderPerson>> = produceState(emptyList(), token, roomId) {
    while (true) {
        try { value = roomRankPeople(token, roomId, "daily", 3).map { it.person } }
        catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { }
        delay(15_000)
    }
}

/** 直播间礼物榜抽屉：使用统一深色玻璃底座和渐变时间周期切换胶囊。 */
@Composable
internal fun LiveRoomRankDialog(token: String, roomId: String, onDismiss: () -> Unit) {
    var period by remember { mutableStateOf("daily") }
    var rows by remember { mutableStateOf(emptyList<RoomRankPerson>()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var refresh by remember { mutableIntStateOf(0) }
    LaunchedEffect(period, refresh) {
        loading = true; error = null
        try { rows = roomRankPeople(token, roomId, period, 50) }
        catch (cancelled: CancellationException) { throw cancelled }
        catch (_: Exception) { error = "榜单暂时无法加载" } finally { loading = false }
    }
    QumiLiveSheet(
        onDismiss = onDismiss,
        headerTitle = "主播礼物榜",
        headerSubtitle = "按选定周期内的实际打赏金币排行",
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            listOf("daily" to "日榜", "weekly" to "周榜", "monthly" to "月榜").forEach { (key, label) ->
                QumiLiveChoicePill(label = label, selected = period == key, onClick = { period = key })
            }
        }
        when {
            loading -> Box(Modifier.fillMaxWidth().padding(vertical = 28.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(26.dp), color = QumiLivePalette.accent, strokeWidth = 2.5.dp)
            }
            error != null -> QumiLiveNoticeBanner(error!!, actionLabel = "重试", onAction = { refresh++ })
            rows.isEmpty() -> QumiLiveEmptyCard(
                icon = Icons.Rounded.CardGiftcard,
                title = "本期还没有礼物记录",
                hint = "送出一件心意礼物即可登上本场贡献榜",
            )
            else -> LazyColumn(Modifier.fillMaxWidth().heightIn(max = 340.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(rows.size) { index ->
                    val row = rows[index]
                    Row(
                        Modifier.fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(if (index == 0) QumiLivePalette.cardBgElevated else QumiLivePalette.cardBg)
                            .border(0.7.dp, QumiLivePalette.cardBorder, RoundedCornerShape(14.dp))
                            .padding(horizontal = 13.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("${index + 1}", Modifier.width(28.dp), color = rankColor(index), fontSize = 16.sp, fontWeight = FontWeight.Bold)
                        LiveHeaderAvatar(row.person, Modifier.size(36.dp))
                        Text(row.person.name, Modifier.weight(1f).padding(start = 10.dp), color = QumiLivePalette.ink, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Text("${row.coins} 金币", color = QumiLivePalette.gold, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

private fun rankColor(index: Int) = when (index) {
    0 -> Color(0xFFF3C667)
    1 -> Color(0xFFC4CFE6)
    2 -> Color(0xFFDF9E74)
    else -> QumiLivePalette.muted
}

/** 直播间在线观众抽屉：统一样式的深色列表与空状态提示。 */
@Composable
internal fun LiveRoomViewersDialog(token: String, roomId: String, ownId: Long, onDismiss: () -> Unit) {
    var users by remember { mutableStateOf(emptyList<PublicUser>()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    var profile by remember { mutableStateOf<PublicUser?>(null) }
    LaunchedEffect(roomId, refresh) {
        loading = true; error = false
        try {
            val api = LivePlatformApi()
            val rows = api.businessRequest(token, "/rooms/$roomId/activity").getJSONArray("viewers")
            users = (0 until rows.length()).mapNotNull { i ->
                val row = rows.getJSONObject(i); val id = row.getLong("user_id")
                api.searchUsers(token, id.toString()).firstOrNull { it.id == id }
            }
        } catch (cancelled: CancellationException) { throw cancelled }
        catch (_: Exception) { error = true } finally { loading = false }
    }
    QumiLiveSheet(
        onDismiss = onDismiss,
        headerTitle = "房间观众",
        headerSubtitle = "点击观众头像可查看主页资料或私信互动",
        headerBadge = if (users.isNotEmpty()) "${users.size} 人在线" else null,
    ) {
        when {
            loading -> Box(Modifier.fillMaxWidth().padding(vertical = 28.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(26.dp), color = QumiLivePalette.accent, strokeWidth = 2.5.dp)
            }
            error -> QumiLiveNoticeBanner("观众列表读取失败", actionLabel = "重试", onAction = { refresh++ })
            users.isEmpty() -> QumiLiveEmptyCard(
                icon = Icons.Rounded.Group,
                title = "还没有观众进入",
                hint = "直播开播后进入房间的观众会实时展示在这里",
            )
            else -> LazyColumn(Modifier.fillMaxWidth().heightIn(max = 340.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(users.size) { index ->
                    val user = users[index]
                    Row(
                        Modifier.fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(QumiLivePalette.cardBg)
                            .border(0.7.dp, QumiLivePalette.cardBorder, RoundedCornerShape(14.dp))
                            .clickable { profile = user }
                            .padding(horizontal = 13.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        QumiUserAvatar(user.avatar, user.username, Modifier.size(38.dp))
                        Text(user.username, Modifier.weight(1f).padding(start = 12.dp), color = QumiLivePalette.ink, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Text("查看主页", color = QumiLivePalette.accent, fontSize = 12.sp)
                    }
                }
            }
        }
    }
    profile?.let { DirectChatProfile(token, it.id, ownId, it.username, onBack = { profile = null }) }
}
